package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Build-time metadata (overridden via -ldflags in CI and build scripts).
var (
	AppVersion = "v1.4.0"
	RepoOwner  = "Alekeks"
	RepoName   = "ForeverForge"
)

type UpdaterConfig struct {
	GitHubToken string `json:"github_token,omitempty"`
	AutoCheck   bool   `json:"auto_check"`
}

type UpdateCheckResult struct {
	Status         string `json:"status"` // "idle" | "checking" | "up_to_date" | "update_available" | "auth_required" | "auth_invalid" | "error"
	CurrentVersion string `json:"currentVersion"`
	LatestVersion  string `json:"latestVersion,omitempty"`
	ReleaseName    string `json:"releaseName,omitempty"`
	ReleaseNotes   string `json:"releaseNotes,omitempty"`
	ReleaseURL     string `json:"releaseUrl,omitempty"`
	PublishedAt    string `json:"publishedAt,omitempty"`
	AssetName      string `json:"assetName,omitempty"`
	AssetSize      int64  `json:"assetSize,omitempty"`
	HasChecksum    bool   `json:"hasChecksum,omitempty"`
	CheckedAt      int64  `json:"checkedAt,omitempty"`
	Message        string `json:"message,omitempty"`

	// Internal download URLs (not exposed in status JSON)
	assetAPIURL    string
	assetDirectURL string
	checksumAPIURL string
	checksumDirect string
}

type UpdateProgress struct {
	Active          bool   `json:"active"`
	Phase           string `json:"phase"` // "idle" | "downloading" | "verifying" | "installing" | "restarting" | "error"
	DownloadedBytes int64  `json:"downloadedBytes"`
	TotalBytes      int64  `json:"totalBytes"`
	Percent         int    `json:"percent"`
	Message         string `json:"message,omitempty"`
}

type UpdaterStatusResponse struct {
	DesktopMode    bool              `json:"desktopMode"`
	Platform       string            `json:"platform"`
	CurrentVersion string            `json:"currentVersion"`
	Repo           string            `json:"repo"`
	RepoURL        string            `json:"repoUrl"`
	ReleasesURL    string            `json:"releasesUrl"`
	AutoCheck      bool              `json:"autoCheck"`
	HasToken       bool              `json:"hasToken"`
	TokenSource    string            `json:"tokenSource"` // "saved" | "env" | "gh-cli" | "none"
	Check          UpdateCheckResult `json:"check"`
	Progress       UpdateProgress    `json:"progress"`
}

type githubRelease struct {
	TagName     string        `json:"tag_name"`
	Name        string        `json:"name"`
	Body        string        `json:"body"`
	HTMLURL     string        `json:"html_url"`
	PublishedAt string        `json:"published_at"`
	Draft       bool          `json:"draft"`
	Prerelease  bool          `json:"prerelease"`
	Assets      []githubAsset `json:"assets"`
}

type githubAsset struct {
	Name               string `json:"name"`
	Size               int64  `json:"size"`
	URL                string `json:"url"`
	BrowserDownloadURL string `json:"browser_download_url"`
}

type Updater struct {
	mu          sync.Mutex
	apiBaseURL  string
	configPath  string
	exePath     string
	httpClient  *http.Client
	config      UpdaterConfig
	check       UpdateCheckResult
	progress    UpdateProgress
	onRestart   func(exePath string) error
	onExit      func()
	ghTokenOnce bool
	ghTokenVal  string
}

func newUpdater(shutdownFn func()) *Updater {
	exe, _ := os.Executable()
	if resolved, err := filepath.EvalSymlinks(exe); err == nil {
		exe = resolved
	}
	u := &Updater{
		apiBaseURL: "https://api.github.com",
		configPath: defaultConfigPath(),
		exePath:    exe,
		httpClient: &http.Client{
			Timeout: 120 * time.Second,
			CheckRedirect: func(req *http.Request, via []*http.Request) error {
				if len(via) >= 10 {
					return errors.New("too many redirects")
				}
				// Strip GitHub Authorization header when redirected to signed cloud storage hosts
				if len(via) > 0 && req.URL.Host != via[0].URL.Host {
					req.Header.Del("Authorization")
				}
				return nil
			},
		},
		config: UpdaterConfig{AutoCheck: true},
		check: UpdateCheckResult{
			Status:         "idle",
			CurrentVersion: AppVersion,
		},
		progress: UpdateProgress{Phase: "idle"},
		onRestart: func(path string) error {
			return startDetachedExecutable(path)
		},
		onExit: func() {
			if shutdownFn != nil {
				shutdownFn()
			}
			os.Exit(0)
		},
	}
	u.loadConfig()
	return u
}

func defaultConfigPath() string {
	dir, err := os.UserConfigDir()
	if err != nil || dir == "" {
		dir = os.TempDir()
	}
	return filepath.Join(dir, "ForeverForge", "config.json")
}

// cleanupPreviousBinary removes leftover ForeverForge.exe.old created during an in-place Windows self-update.
func cleanupPreviousBinary() {
	exe, err := os.Executable()
	if err != nil || exe == "" {
		return
	}
	oldPath := exe + ".old"
	if _, err := os.Stat(oldPath); err == nil {
		_ = os.Remove(oldPath)
	}
	newPath := exe + ".new"
	if _, err := os.Stat(newPath); err == nil {
		_ = os.Remove(newPath)
	}
}

func (u *Updater) loadConfig() {
	raw, err := os.ReadFile(u.configPath)
	if err != nil {
		return
	}
	var cfg UpdaterConfig
	if err := json.Unmarshal(raw, &cfg); err == nil {
		u.config = cfg
	}
}

func (u *Updater) saveConfigLocked() error {
	if err := os.MkdirAll(filepath.Dir(u.configPath), 0o700); err != nil {
		return err
	}
	raw, err := json.MarshalIndent(u.config, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(u.configPath, raw, 0o600)
}

func (u *Updater) resolveTokenLocked() (string, string) {
	if tok := strings.TrimSpace(u.config.GitHubToken); tok != "" {
		return tok, "saved"
	}
	for _, envKey := range []string{"FOREVERFORGE_GITHUB_TOKEN", "GITHUB_TOKEN", "GH_TOKEN"} {
		if tok := strings.TrimSpace(os.Getenv(envKey)); tok != "" {
			return tok, "env"
		}
	}
	if !u.ghTokenOnce {
		u.ghTokenOnce = true
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		cmd := exec.CommandContext(ctx, "gh", "auth", "token")
		hideCommandWindow(cmd)
		if out, err := cmd.Output(); err == nil {
			u.ghTokenVal = strings.TrimSpace(string(out))
		}
	}
	if u.ghTokenVal != "" {
		return u.ghTokenVal, "gh-cli"
	}
	return "", "none"
}

func (u *Updater) Status() UpdaterStatusResponse {
	u.mu.Lock()
	defer u.mu.Unlock()
	tok, source := u.resolveTokenLocked()
	repo := RepoOwner + "/" + RepoName
	return UpdaterStatusResponse{
		DesktopMode:    true,
		Platform:       runtime.GOOS,
		CurrentVersion: AppVersion,
		Repo:           repo,
		RepoURL:        "https://github.com/" + repo,
		ReleasesURL:    "https://github.com/" + repo + "/releases",
		AutoCheck:      u.config.AutoCheck,
		HasToken:       tok != "",
		TokenSource:    source,
		Check:          u.check,
		Progress:       u.progress,
	}
}

func (u *Updater) UpdateConfig(token *string, clearToken bool, autoCheck *bool) error {
	u.mu.Lock()
	defer u.mu.Unlock()
	if clearToken {
		u.config.GitHubToken = ""
	} else if token != nil {
		u.config.GitHubToken = strings.TrimSpace(*token)
	}
	if autoCheck != nil {
		u.config.AutoCheck = *autoCheck
	}
	return u.saveConfigLocked()
}

// compareSemver returns 1 if a > b, -1 if a < b, 0 if equal.
func compareSemver(a, b string) int {
	pa := parseSemverParts(a)
	pb := parseSemverParts(b)
	for i := 0; i < 3; i++ {
		if pa[i] > pb[i] {
			return 1
		}
		if pa[i] < pb[i] {
			return -1
		}
	}
	return 0
}

func parseSemverParts(v string) [3]int {
	v = strings.TrimSpace(v)
	v = strings.TrimPrefix(v, "v")
	v = strings.TrimPrefix(v, "V")
	if idx := strings.IndexAny(v, "-+"); idx >= 0 {
		v = v[:idx]
	}
	segs := strings.Split(v, ".")
	var out [3]int
	for i := 0; i < 3 && i < len(segs); i++ {
		if n, err := strconv.Atoi(segs[i]); err == nil {
			out[i] = n
		}
	}
	return out
}

func (u *Updater) CheckForUpdate(ctx context.Context) UpdateCheckResult {
	u.mu.Lock()
	token, tokenSource := u.resolveTokenLocked()
	u.check.Status = "checking"
	u.check.CurrentVersion = AppVersion
	u.check.Message = "Checking GitHub Releases…"
	u.mu.Unlock()

	endpoint := fmt.Sprintf("%s/repos/%s/%s/releases/latest", strings.TrimRight(u.apiBaseURL, "/"), RepoOwner, RepoName)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return u.setCheckError(fmt.Sprintf("Invalid update URL: %v", err))
	}
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "ForeverForge/"+AppVersion)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}

	resp, err := u.httpClient.Do(req)
	if err != nil {
		return u.setCheckError(fmt.Sprintf("Could not reach GitHub: %v", err))
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden {
		res := UpdateCheckResult{
			CurrentVersion: AppVersion,
			ReleaseURL:     fmt.Sprintf("https://github.com/%s/%s/releases", RepoOwner, RepoName),
			CheckedAt:      time.Now().Unix(),
		}
		if token == "" {
			res.Status = "auth_required"
			res.Message = fmt.Sprintf("%s/%s is a private GitHub repository. Save a read-only GitHub token once (Contents: Read) or sign in with `gh auth login` to enable automatic one-click updates.", RepoOwner, RepoName)
		} else {
			res.Status = "auth_invalid"
			res.Message = fmt.Sprintf("GitHub returned HTTP %d using %s token. Verify the token has Contents: Read permission on %s/%s.", resp.StatusCode, tokenSource, RepoOwner, RepoName)
		}
		u.mu.Lock()
		u.check = res
		u.mu.Unlock()
		return res
	}

	if resp.StatusCode != http.StatusOK {
		return u.setCheckError(fmt.Sprintf("GitHub Releases API returned HTTP %d", resp.StatusCode))
	}

	var rel githubRelease
	if err := json.NewDecoder(resp.Body).Decode(&rel); err != nil {
		return u.setCheckError(fmt.Sprintf("Failed to parse release metadata: %v", err))
	}

	var exeAsset *githubAsset
	var shaAsset *githubAsset
	for i := range rel.Assets {
		a := &rel.Assets[i]
		nameLower := strings.ToLower(a.Name)
		if nameLower == "foreverforge.exe" {
			exeAsset = a
		} else if nameLower == "foreverforge.exe.sha256" {
			shaAsset = a
		}
	}

	res := UpdateCheckResult{
		CurrentVersion: AppVersion,
		LatestVersion:  rel.TagName,
		ReleaseName:    rel.Name,
		ReleaseNotes:   strings.TrimSpace(rel.Body),
		ReleaseURL:     rel.HTMLURL,
		PublishedAt:    rel.PublishedAt,
		CheckedAt:      time.Now().Unix(),
	}
	if exeAsset != nil {
		res.AssetName = exeAsset.Name
		res.AssetSize = exeAsset.Size
		res.assetAPIURL = exeAsset.URL
		res.assetDirectURL = exeAsset.BrowserDownloadURL
	}
	if shaAsset != nil {
		res.HasChecksum = true
		res.checksumAPIURL = shaAsset.URL
		res.checksumDirect = shaAsset.BrowserDownloadURL
	}

	if compareSemver(rel.TagName, AppVersion) > 0 {
		if exeAsset == nil {
			res.Status = "error"
			res.Message = fmt.Sprintf("Release %s was found, but ForeverForge.exe is still building on GitHub Actions. Try again in a minute.", rel.TagName)
		} else {
			res.Status = "update_available"
			res.Message = fmt.Sprintf("ForeverForge %s is ready to install.", rel.TagName)
		}
	} else {
		res.Status = "up_to_date"
		res.Message = fmt.Sprintf("You are running the latest version (%s).", AppVersion)
	}

	u.mu.Lock()
	u.check = res
	u.mu.Unlock()
	return res
}

func (u *Updater) setCheckError(msg string) UpdateCheckResult {
	res := UpdateCheckResult{
		Status:         "error",
		CurrentVersion: AppVersion,
		ReleaseURL:     fmt.Sprintf("https://github.com/%s/%s/releases", RepoOwner, RepoName),
		CheckedAt:      time.Now().Unix(),
		Message:        msg,
	}
	u.mu.Lock()
	u.check = res
	u.mu.Unlock()
	return res
}

func (u *Updater) StartInstall() error {
	u.mu.Lock()
	if u.progress.Active {
		u.mu.Unlock()
		return errors.New("an update is already in progress")
	}
	if u.check.Status != "update_available" || (u.check.assetAPIURL == "" && u.check.assetDirectURL == "") {
		u.mu.Unlock()
		return errors.New("no downloadable update is currently available")
	}
	checkCopy := u.check
	token, _ := u.resolveTokenLocked()
	u.progress = UpdateProgress{
		Active:     true,
		Phase:      "downloading",
		TotalBytes: checkCopy.AssetSize,
		Percent:    0,
		Message:    fmt.Sprintf("Downloading ForeverForge %s…", checkCopy.LatestVersion),
	}
	u.mu.Unlock()

	go u.runInstall(checkCopy, token)
	return nil
}

func (u *Updater) setInstallError(msg string) {
	u.mu.Lock()
	u.progress = UpdateProgress{
		Active:  false,
		Phase:   "error",
		Message: msg,
	}
	u.mu.Unlock()
}

func (u *Updater) downloadAssetBytes(url, token string) ([]byte, error) {
	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/octet-stream")
	req.Header.Set("User-Agent", "ForeverForge/"+AppVersion)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := u.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("HTTP %d", resp.StatusCode)
	}
	return io.ReadAll(io.LimitReader(resp.Body, 4096))
}

func (u *Updater) runInstall(check UpdateCheckResult, token string) {
	// Prefer the GitHub Asset API URL when authenticated (required for private repos),
	// falling back to direct browser_download_url if API URL is absent.
	downloadURL := check.assetAPIURL
	if downloadURL == "" {
		downloadURL = check.assetDirectURL
	}

	req, err := http.NewRequest(http.MethodGet, downloadURL, nil)
	if err != nil {
		u.setInstallError(fmt.Sprintf("Invalid download URL: %v", err))
		return
	}
	req.Header.Set("Accept", "application/octet-stream")
	req.Header.Set("User-Agent", "ForeverForge/"+AppVersion)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}

	resp, err := u.httpClient.Do(req)
	if err != nil {
		u.setInstallError(fmt.Sprintf("Download failed: %v", err))
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		u.setInstallError(fmt.Sprintf("Download failed (HTTP %d)", resp.StatusCode))
		return
	}

	total := check.AssetSize
	if resp.ContentLength > 0 {
		total = resp.ContentLength
	}

	newPath := u.exePath + ".new"
	outFile, err := os.OpenFile(newPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o755)
	if err != nil {
		u.setInstallError(fmt.Sprintf("Cannot write update beside %s (move ForeverForge.exe to a writable folder like Desktop or Downloads): %v", filepath.Base(u.exePath), err))
		return
	}

	hasher := sha256.New()
	var headerBuf [2]byte
	var downloaded int64
	buf := make([]byte, 32*1024)

	for {
		n, readErr := resp.Body.Read(buf)
		if n > 0 {
			if downloaded < 2 {
				for i := 0; i < n && downloaded+int64(i) < 2; i++ {
					headerBuf[downloaded+int64(i)] = buf[i]
				}
			}
			if _, wErr := outFile.Write(buf[:n]); wErr != nil {
				outFile.Close()
				_ = os.Remove(newPath)
				u.setInstallError(fmt.Sprintf("Failed writing update file: %v", wErr))
				return
			}
			_, _ = hasher.Write(buf[:n])
			downloaded += int64(n)

			pct := 0
			if total > 0 {
				pct = int((downloaded * 100) / total)
				if pct > 100 {
					pct = 100
				}
			}
			u.mu.Lock()
			u.progress.DownloadedBytes = downloaded
			u.progress.TotalBytes = total
			u.progress.Percent = pct
			u.mu.Unlock()
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			outFile.Close()
			_ = os.Remove(newPath)
			u.setInstallError(fmt.Sprintf("Download interrupted: %v", readErr))
			return
		}
	}
	if err := outFile.Close(); err != nil {
		_ = os.Remove(newPath)
		u.setInstallError(fmt.Sprintf("Failed finalizing update file: %v", err))
		return
	}

	u.mu.Lock()
	u.progress.Phase = "verifying"
	u.progress.Percent = 100
	u.progress.Message = "Verifying downloaded executable…"
	u.mu.Unlock()

	// Sanity verify: on Windows, downloaded release asset must be a real PE executable ("MZ")
	if runtime.GOOS == "windows" && !bytes.Equal(headerBuf[:], []byte{'M', 'Z'}) {
		_ = os.Remove(newPath)
		u.setInstallError("Downloaded file is not a valid Windows executable (MZ header check failed).")
		return
	}
	if downloaded < 1024 {
		_ = os.Remove(newPath)
		u.setInstallError("Downloaded update file is unexpectedly small; aborting update.")
		return
	}

	// Verify SHA-256 checksum if attached to the release
	if check.HasChecksum {
		shaURL := check.checksumAPIURL
		if shaURL == "" {
			shaURL = check.checksumDirect
		}
		shaRaw, err := u.downloadAssetBytes(shaURL, token)
		if err != nil {
			_ = os.Remove(newPath)
			u.setInstallError(fmt.Sprintf("Failed to download SHA-256 checksum: %v", err))
			return
		}
		expectedHex := strings.ToLower(strings.Fields(string(shaRaw))[0])
		actualHex := hex.EncodeToString(hasher.Sum(nil))
		if expectedHex != "" && expectedHex != actualHex {
			_ = os.Remove(newPath)
			u.setInstallError("SHA-256 checksum mismatch; download may be corrupted. Update aborted.")
			return
		}
	}

	u.mu.Lock()
	u.progress.Phase = "installing"
	u.progress.Message = fmt.Sprintf("Installing ForeverForge %s…", check.LatestVersion)
	u.mu.Unlock()

	oldPath := u.exePath + ".old"
	_ = os.Remove(oldPath)

	// Atomic rename-in-place swap (supported on Windows even while current exe is running)
	if err := os.Rename(u.exePath, oldPath); err != nil {
		_ = os.Remove(newPath)
		u.setInstallError(fmt.Sprintf("Could not replace current executable: %v", err))
		return
	}
	if err := os.Rename(newPath, u.exePath); err != nil {
		// Roll back so the user is never left without ForeverForge.exe
		_ = os.Rename(oldPath, u.exePath)
		_ = os.Remove(newPath)
		u.setInstallError(fmt.Sprintf("Failed moving new executable into place (rolled back): %v", err))
		return
	}

	u.mu.Lock()
	u.progress.Phase = "restarting"
	u.progress.Message = fmt.Sprintf("Updated to %s! Restarting ForeverForge…", check.LatestVersion)
	u.mu.Unlock()

	// Brief pause so the UI receives the "restarting" status before we swap processes
	time.Sleep(450 * time.Millisecond)

	if u.onRestart != nil {
		if err := u.onRestart(u.exePath); err != nil {
			u.setInstallError(fmt.Sprintf("Installed %s, but auto-restart failed (%v). Please reopen ForeverForge.exe manually.", check.LatestVersion, err))
			return
		}
	}
	if u.onExit != nil {
		u.onExit()
	}
}

func (u *Updater) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("/api/updater/status", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, u.Status())
	})

	mux.HandleFunc("/api/updater/check", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost && r.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
		defer cancel()
		u.CheckForUpdate(ctx)
		writeJSON(w, http.StatusOK, u.Status())
	})

	mux.HandleFunc("/api/updater/install", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if err := u.StartInstall(); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": err.Error(), "status": u.Status()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "status": u.Status()})
	})

	mux.HandleFunc("/api/updater/config", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		var payload struct {
			GitHubToken *string `json:"githubToken"`
			ClearToken  bool    `json:"clearToken"`
			AutoCheck   *bool   `json:"autoCheck"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 16*1024)).Decode(&payload); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "invalid JSON body"})
			return
		}
		if err := u.UpdateConfig(payload.GitHubToken, payload.ClearToken, payload.AutoCheck); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
			return
		}
		// Immediately re-check when a new token is saved
		if payload.GitHubToken != nil && strings.TrimSpace(*payload.GitHubToken) != "" {
			ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
			defer cancel()
			u.CheckForUpdate(ctx)
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "status": u.Status()})
	})
}

func writeJSON(w http.ResponseWriter, statusCode int, data any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(statusCode)
	_ = json.NewEncoder(w).Encode(data)
}

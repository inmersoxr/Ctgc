// CTGC Windows launcher. Python and the unchanged Core service are inside the executable.
package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	_ "embed"
	"fmt"
	"io"
	"io/fs"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"strings"
)

//go:embed payload.zip
var payload []byte

func extract(destination string) error {
	r, err := zip.NewReader(bytes.NewReader(payload), int64(len(payload)))
	if err != nil {
		return err
	}
	for _, entry := range r.File {
		if entry.FileInfo().IsDir() || !entry.Mode().IsRegular() || !fs.ValidPath(entry.Name) ||
			strings.ContainsAny(entry.Name, `\:`) {
			return fmt.Errorf("archivo inesperado en el paquete: %q", entry.Name)
		}
		path := filepath.Join(destination, filepath.FromSlash(entry.Name))
		if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
			return err
		}
		source, err := entry.Open()
		if err != nil {
			return err
		}
		err = writeFile(path, source)
		source.Close()
		if err != nil {
			return err
		}
	}
	return nil
}

func writeFile(path string, source io.Reader) error {
	file, err := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		return err
	}
	_, copyErr := io.Copy(file, source)
	closeErr := file.Close()
	if copyErr != nil {
		return copyErr
	}
	return closeErr
}

func prepare(base string) (string, error) {
	fingerprint := sha256.Sum256(payload)
	dest := filepath.Join(base, fmt.Sprintf("runtime-%x", fingerprint[:8]))
	marker := ".bundle-ready"
	if _, err := os.Stat(filepath.Join(dest, marker)); err == nil {
		return dest, nil
	}
	if err := os.MkdirAll(base, 0700); err != nil {
		return "", err
	}
	temporary, err := os.MkdirTemp(base, "extract-")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(temporary)
	fmt.Println("Preparando el entorno incluido de Entity Core…")
	if err := extract(temporary); err != nil {
		return "", err
	}
	if err := os.WriteFile(filepath.Join(temporary, marker), nil, 0600); err != nil {
		return "", err
	}
	if err := os.Rename(temporary, dest); err != nil {
		if _, markerErr := os.Stat(filepath.Join(dest, marker)); markerErr != nil {
			return "", err
		}
	}
	return dest, nil
}

func run() error {
	cache, err := os.UserCacheDir()
	if err != nil {
		return err
	}
	base := filepath.Join(cache, "CTGC", "EntityCore")
	root, err := prepare(base)
	if err != nil {
		return err
	}
	if len(os.Args) > 1 && os.Args[1] == "--verify-package" {
		for _, name := range []string{"runtime/python.exe", "runtime/cloudflared.exe",
			"runtime/Lib/site-packages/uvicorn/__init__.py", "install.py", "grant.json", "bootstrap.json",
			"core/services/entity-api/app/main.py"} {
			if _, err := os.Stat(filepath.Join(root, filepath.FromSlash(name))); err != nil {
				return err
			}
		}
		fmt.Println("Contenido del instalador verificado.")
		return nil
	}
	cmd := exec.Command(filepath.Join(root, "runtime", "python.exe"), "-E", "-s",
		filepath.Join(root, "install.py"), "--state-dir", base)
	cmd.Dir = root
	cmd.Stdin, cmd.Stdout, cmd.Stderr = os.Stdin, os.Stdout, os.Stderr
	// Let the Python launcher receive Ctrl+C and stop its children plus SQLite cleanly.
	signals := make(chan os.Signal, 1)
	signal.Notify(signals, os.Interrupt)
	defer signal.Stop(signals)
	return cmd.Run()
}

func main() {
	fmt.Println("Entity Core · CTGC")
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "Error al iniciar Entity Core:", err)
		fmt.Fprintln(os.Stderr, "Pulsa Enter para cerrar.")
		fmt.Fscanln(os.Stdin)
		os.Exit(1)
	}
}

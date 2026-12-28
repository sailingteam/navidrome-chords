package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"path"
	"regexp"
	"strings"
	"unicode"
)

type Track struct{ Artist, Title string }
type Settings struct {
	Files         []string
	Transpose     int
	Input, Output string
	Aliases       map[string]string
}
type Provider interface {
	Lookup(Track, Settings) (string, error)
}
type Local struct{ fs.FS }

var edition = regexp.MustCompile(`(?i)\s*(?:[\[(]|-\s*)(?:\d{4}\s+)?remaster(?:ed)?(?:\s+\d{4})?[\])]?$\z`)

func key(s string) string {
	var out strings.Builder
	latin := []string{"a", "b", "v", "g", "d", "dj", "e", "z", "z", "i", "j", "k", "l", "lj", "m", "n", "nj", "o", "p", "r", "s", "t", "c", "u", "f", "h", "c", "c", "dz", "s"}
	for _, r := range strings.ToLower(s) {
		if i := strings.IndexRune("абвгдђежзијклљмнњопрстћуфхцчџш", r); i >= 0 {
			out.WriteString(latin[i/2])
			continue
		}
		switch r {
		case 'đ':
			out.WriteString("dj")
		case 'č', 'ć':
			out.WriteByte('c')
		case 'š':
			out.WriteByte('s')
		case 'ž':
			out.WriteByte('z')
		default:
			if unicode.IsLetter(r) || unicode.IsNumber(r) {
				out.WriteRune(r)
			}
		}
	}
	return out.String()
}
func read(f fs.FS, name string) (string, error) {
	h, e := f.Open(name)
	if e != nil {
		return "", e
	}
	defer h.Close()
	b, e := io.ReadAll(io.LimitReader(h, 262145))
	if len(b) > 262144 {
		return "", fmt.Errorf("%s exceeds 256 KiB", name)
	}
	return strings.TrimPrefix(string(b), "\ufeff"), e
}
func (l Local) Lookup(t Track, s Settings) (string, error) {
	names := s.Files
	if names == nil {
		entries, e := fs.ReadDir(l.FS, ".")
		if e != nil {
			return "", e
		}
		for _, d := range entries {
			if d.Type().IsRegular() {
				names = append(names, d.Name())
			}
		}
	}
	artist, title := key(t.Artist), key(t.Title)
	if artist == "" || title == "" {
		return "", nil
	}
	for a, b := range s.Aliases {
		if key(a) == artist {
			artist = key(b)
			break
		}
	}
	best, name, tie := 0, "", false
	for _, file := range names {
		if !fs.ValidPath(file) || strings.ContainsAny(file, "/\\:") {
			continue
		}
		ext := path.Ext(file)
		rank := 2
		switch strings.ToLower(ext) {
		case ".cho", ".chordpro", ".pro":
		case ".txt":
			rank = 1
		default:
			continue
		}
		a, b, ok := strings.Cut(strings.TrimSuffix(file, ext), " - ")
		if !ok || key(a) != artist {
			continue
		}
		if key(b) == title {
			rank += 4
		} else if key(b) != key(edition.ReplaceAllString(strings.TrimSpace(t.Title), "")) {
			continue
		}
		if rank > best {
			best, name, tie = rank, file, false
		} else if rank == best {
			tie = true
		}
	}
	if tie {
		return "", fmt.Errorf("ambiguous local charts for %v", t)
	}
	if name == "" {
		return "", nil
	}
	raw, e := read(l.FS, name)
	if e != nil {
		return "", e
	}
	return render(raw, !strings.EqualFold(path.Ext(name), ".txt"), s), nil
}
func resolve(t Track, f fs.FS, providers ...Provider) (string, error) {
	var s Settings
	raw, e := read(f, "settings.json")
	if e == nil {
		if e = json.Unmarshal([]byte(raw), &s); e != nil {
			return "", e
		}
	} else if !errors.Is(e, fs.ErrNotExist) {
		return "", e
	}
	if s.Input == "" {
		s.Input = "international"
	}
	if s.Output == "" || s.Output == "original" {
		s.Output = s.Input
	}
	for _, v := range []string{s.Input, s.Output} {
		if v != "international" && v != "european" {
			return "", fmt.Errorf("unknown notation %q", v)
		}
	}
	for _, p := range providers {
		v, e := p.Lookup(t, s)
		if e != nil || v != "" {
			return v, e
		}
	}
	return "", nil
}

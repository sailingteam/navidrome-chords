package main

import (
	"testing"
	"testing/fstest"
)

func TestMatching(t *testing.T) {
	f := fstest.MapFS{"Djordje Balasevic - Dodji.cho": {Data: []byte("[Hm]Žuti [B]sat")}, "settings.json": {Data: []byte(`{"input":"european","output":"international"}`)}}
	for _, a := range []string{"Đorđe Balašević", "Ђорђе Балашевић"} {
		v, e := resolve(Track{a, "Dođi (Remastered 2015)"}, f, Local{f})
		if e != nil || v != "Bm   Bb\nŽuti sat" {
			t.Fatal(v, e)
		}
	}
	v, e := resolve(Track{"Other", "Dodji"}, f, Local{f})
	if e != nil || v != "" {
		t.Fatal(v, e)
	}
}
func TestRendering(t *testing.T) {
	for _, c := range []struct {
		raw, want string
		pro       bool
		settings  Settings
	}{
		{"C/G    Am7\r\nČuješ li", "D/A    Bm7\nČuješ li", false, Settings{Transpose: 2}},
		{"[B]a   [Bb]b", "H   B\na   b", true, Settings{Output: "european"}},
		{"[C]Night", "B\nNight", true, Settings{Transpose: -1}},
		{"A quiet day", "A quiet day", false, Settings{Transpose: 1}},
	} {
		if got := render(c.raw, c.pro, c.settings); got != c.want {
			t.Errorf("%q != %q", got, c.want)
		}
	}
}

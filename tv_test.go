package main

import (
	"testing"
	"testing/fstest"
)

func TestTVExport(t *testing.T) {
	f := fstest.MapFS{"tv/song.json": {Data: []byte(`{"artist":"A","title":"Title","lang":"eng","srt":"timed","original":"source"}`)}}
	items := tvChart(f, "song", Track{"A", "Title"})
	if len(items) != 2 || items[0]["text"] != "timed" || items[1]["text"] != "source" {
		t.Fatal(items)
	}
	for _, id := range []string{"../song", "missing", ""} {
		if len(tvChart(f, id, Track{"A", "Title"})) != 0 {
			t.Fatal(id)
		}
	}
	if len(tvChart(f, "song", Track{"A", "Other"})) != 0 {
		t.Fatal("stale export")
	}
}

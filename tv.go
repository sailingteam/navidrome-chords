package main

import (
	"encoding/json"
	"io/fs"
	"regexp"
)

var tvID = regexp.MustCompile("^[a-zA-Z0-9_-]{1,128}$")

// Only explicit, track-specific exports take precedence over local charts.
func tvChart(f fs.FS, id string, t Track) []map[string]string {
	items := []map[string]string{}
	if !tvID.MatchString(id) {
		return items
	}
	raw, err := read(f, "tv/"+id+".json")
	if err != nil {
		return items
	}
	var data struct{ Artist, Title, SRT, Original, Lang string }
	if json.Unmarshal([]byte(raw), &data) != nil || data.Artist != t.Artist || data.Title != t.Title || data.SRT == "" {
		return items
	}
	items = append(items, map[string]string{"lang": data.Lang, "text": data.SRT})
	if data.Original != "" {
		items = append(items, map[string]string{"lang": "und", "text": data.Original})
	}
	return items
}

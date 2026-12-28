package main

import (
	"regexp"
	"strings"
	"unicode/utf8"
)

var chord = regexp.MustCompile("^([A-H][#b]?)((?:maj|min|dim|aug|sus|add|m|[0-9#b()+-])*)(?:/([A-H][#b]?))?$")
var token = regexp.MustCompile("\\S+")
var inline = regexp.MustCompile("\\[([^\\]]+)\\]")

func note(n string, s Settings) string {
	if n == "" || s.Transpose%12 == 0 && s.Input == s.Output {
		return n
	}
	i := map[byte]int{'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11, 'H': 11}[n[0]]
	if n == "B" && s.Input == "european" {
		i = 10
	}
	if len(n) > 1 {
		if n[1] == '#' {
			i++
		} else {
			i--
		}
	}
	i = (i + 24 + s.Transpose%12) % 12
	if s.Output == "european" {
		return strings.Fields("C C# D Eb E F F# G Ab A B H")[i]
	}
	return strings.Fields("C C# D Eb E F F# G Ab A Bb B")[i]
}
func shift(n string, s Settings) string {
	m := chord.FindStringSubmatch(n)
	if m == nil {
		return n
	}
	v := note(m[1], s) + m[2]
	if m[3] != "" {
		v += "/" + note(m[3], s)
	}
	return v
}
func put(row string, column int, v string) string {
	gap := column - utf8.RuneCountInString(row)
	if row != "" && gap < 1 {
		gap = 1
	}
	return row + strings.Repeat(" ", gap) + v
}
func render(raw string, pro bool, s Settings) string {
	var lines []string
	for _, line := range strings.Split(strings.ReplaceAll(raw, "\r", ""), "\n") {
		line = strings.ReplaceAll(line, "\t", "    ")
		if pro {
			if strings.HasPrefix(line, "{") && strings.HasSuffix(line, "}") {
				k, v, _ := strings.Cut(line[1:len(line)-1], ":")
				switch k {
				case "comment", "c", "capo", "key":
					v = strings.TrimSpace(v)
					if k == "key" {
						v = "Key " + shift(v, s)
					}
					if k == "capo" {
						v = "Capo " + v
					}
					lines = append(lines, v)
				}
				continue
			}
			row, words, last := "", "", 0
			for _, p := range inline.FindAllStringSubmatchIndex(line, -1) {
				n := line[p[2]:p[3]]
				if !chord.MatchString(n) {
					continue
				}
				words += line[last:p[0]]
				row = put(row, utf8.RuneCountInString(words), shift(n, s))
				last = p[1]
			}
			if row != "" {
				lines = append(lines, row)
				line = words + line[last:]
				if line == "" {
					continue
				}
			}
		} else {
			row := ""
			for _, p := range token.FindAllStringIndex(line, -1) {
				n := line[p[0]:p[1]]
				if !chord.MatchString(n) {
					row = ""
					break
				}
				row = put(row, utf8.RuneCountInString(line[:p[0]]), shift(n, s))
			}
			if row != "" {
				line = row
			}
		}
		lines = append(lines, line)
	}
	return strings.Trim(strings.Join(lines, "\n"), "\n")
}

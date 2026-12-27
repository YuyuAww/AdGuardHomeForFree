# Merge the filters / whitelist_filters sections of AdGuardHome.yaml.
#
# Usage:
#   awk -v f1=block.frag -v f2=allow.frag -f filters_merge.awk AdGuardHome.yaml
#
# f1 replaces the whole `filters:` section and f2 replaces `whitelist_filters:`,
# keeping every other line untouched.  A section ends at the next top-level key,
# so indented lines, blank lines and indented comments belong to the section.
# Both `filters:` and the inline-empty `filters: []` form are matched.

BEGIN {
  frag1 = ""
  frag2 = ""
  while ((getline line < f1) > 0) frag1 = frag1 line "\n"
  close(f1)
  while ((getline line < f2) > 0) frag2 = frag2 line "\n"
  close(f2)
  seen1 = 0
  seen2 = 0
  skip = 0
}

{
  # Normalise CRLF so the regexes below never trip on a trailing \r.
  sub(/\r$/, "")
  # A top-level key ends the section we are replacing.
  if (skip && $0 ~ /^[^ \t]/) skip = 0
}

!skip && /^filters:[ \t]*(\[[ \t]*\])?[ \t]*$/ {
  printf "%s", frag1
  seen1 = 1
  skip = 1
  next
}

!skip && /^whitelist_filters:[ \t]*(\[[ \t]*\])?[ \t]*$/ {
  printf "%s", frag2
  seen2 = 1
  skip = 1
  next
}

skip { next }

{ print }

END {
  if (!seen1) printf "%s", frag1
  if (!seen2) printf "%s", frag2
}

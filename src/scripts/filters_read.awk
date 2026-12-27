# Emit one line per filter subscription found in AdGuardHome.yaml.
#
# Output: <section>\t<enabled>\t<name>\t<url>\t<id>
#   section = block | allow
# Quoted and unquoted scalars are both accepted.  A missing enabled key counts
# as active, which is what AdGuardHome itself assumes.

function unquote(v) {
  sub(/^[ \t]+/, "", v)
  sub(/[ \t]+$/, "", v)
  if (v ~ /^".*"$/ || v ~ /^'.*'$/) v = substr(v, 2, length(v) - 2)
  return v
}

function flush() {
  if (sec != "" && (url != "" || name != ""))
    printf "%s\t%d\t%s\t%s\t%s\n", sec, enabled, name, url, id
  url = ""; name = ""; id = ""; enabled = 1
}

function take(line,   k, v, i) {
  sub(/^[ \t]*-?[ \t]*/, "", line)
  i = index(line, ":")
  if (i <= 0) return
  k = substr(line, 1, i - 1)
  v = substr(line, i + 1)
  if (k == "enabled") {
    v = unquote(v)
    enabled = (v == "true" || v == "yes") ? 1 : 0
  } else if (k == "url") {
    url = unquote(v)
  } else if (k == "name") {
    name = unquote(v)
  } else if (k == "id") {
    id = unquote(v)
  }
}

{ sub(/\r$/, "") }

/^filters:[ \t]*(\[[ \t]*\])?[ \t]*$/ { flush(); sec = "block"; next }
/^whitelist_filters:[ \t]*(\[[ \t]*\])?[ \t]*$/ { flush(); sec = "allow"; next }
/^[^ \t]/ { flush(); sec = ""; next }
sec == "" { next }
/^[ \t]*-[ \t]/ { flush(); take($0); next }
/^[ \t]+[A-Za-z_]+:/ { take($0); next }

END { flush() }

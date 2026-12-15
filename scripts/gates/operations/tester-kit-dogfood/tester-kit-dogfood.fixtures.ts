// External tools of dogfood.ts: the browser answers from the environment.
export const DOGFOOD_STUBS = {
  "agent-browser": `if [ -n "$FAIL_ON" ]; then
  case "$*" in
    $FAIL_ON) bump fail; [ "$n" -le "$FAILS" ] && exit 4 ;;
  esac
fi
page=""; [ -f "$ROOT/page" ] && page=$(/bin/cat "$ROOT/page")
case "$1" in
  session) echo stub-session ;;
  open) echo "\${2#http://localhost:8080}" > "$ROOT/page" ;;
  cookies)
    case "$2" in
      clear) rec session "$AGENT_BROWSER_SESSION" ;;
      get)
        default='{"data":{"cookies":[{"name":"other","value":"x"},{"name":"weeklyreport_session","value":"fake-session"}]}}'
        printf '%s\\n' "\${COOKIES:-$default}" ;;
    esac ;;
  eval)
    case "$2" in
      "location.pathname") echo '"/home/lead"' ;;
      "location.pathname + location.search") printf '"%s"\\n' "\${REDIRECT:-$page}" ;;
    esac ;;
  snapshot)
    i=0
    while [ "$i" -lt "\${SNAPSHOT_LINES:-5}" ]; do echo "- node $i"; i=$((i + 1)); done ;;
  console) echo "console line" ;;
  errors) if [ "$page" = "$ERROR_PAGE" ]; then printf 'boom\\n\\nbang\\n'; fi ;;
  wait|fill|click|screenshot) ;;
  *) unexpected "$@" ;;
esac`,
  npx: `for argument in "$@"; do
  case "$argument" in
    weeklyreport_session=@*)
      file=\${argument#*=@}
      mode=$(/bin/ls -l "$file")
      rec cookie "\${mode%% *}" "$(/bin/cat "$file")" ;;
  esac
done
echo report
echo noise >&2
exit "\${NPX_STATUS:-0}"`,
};

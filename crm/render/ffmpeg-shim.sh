#!/bin/sh
# ffmpeg shim — installed at /opt/remotion-bin/ffmpeg in the render
# worker image. Replaces the Remotion-bundled ffmpeg so Remotion's
# pre-stitcher pass can use Debian's NVENC-enabled system ffmpeg.
#
# Why a shell shim (and not Node):
#   An earlier Node version of this file broke Remotion's stdin
#   piping. Remotion sends MJPEG frames to ffmpeg via `-f image2pipe
#   -i -` at 60fps. Node's spawnSync buffers the parent stdin until
#   the child exits — for an unbounded image stream that means OOM
#   or EPIPE before any frames reach ffmpeg. A shell wrapper using
#   `exec` doesn't have an intermediate process at all: the shell
#   process is REPLACED by ffmpeg, so Remotion's stdio file
#   descriptors pass through directly.
#
# What it rewrites:
#   libfdk_aac        → aac          (Debian ffmpeg lacks libfdk_aac;
#                                     native aac at 320k is
#                                     indistinguishable in blind tests)
#   -cutoff <value>   → (dropped)    libfdk-specific freq cutoff arg;
#                                     native aac doesn't accept it
#
# Diagnostic logging:
#   Each invocation's raw args are appended to /tmp/ffmpeg-shim.log
#   so we can verify whether Remotion's pre-stitcher pass actually
#   requested h264_nvenc (proving GPU acceleration kicked in) vs
#   libx264 (proving the override fell back).

# Log raw args — best effort, never block ffmpeg on logging.
{
  printf '%s' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  for a in "$@"; do printf ' %s' "$a"; done
  printf '\n'
} >> /tmp/ffmpeg-shim.log 2>/dev/null

# Rebuild the argument list in place. POSIX sh trick: shift the
# current arg off the front, append the (possibly-rewritten) arg
# to the back via `set -- "$@" X`. After `total` iterations the
# original args are gone and "$@" holds only the rewritten ones.
total=$#
i=0
skip_next=0
while [ "$i" -lt "$total" ]; do
  arg="$1"
  shift
  i=$((i + 1))
  if [ "$skip_next" -eq 1 ]; then
    skip_next=0
    continue
  fi
  case "$arg" in
    libfdk_aac)
      set -- "$@" aac
      ;;
    -cutoff)
      skip_next=1
      ;;
    *)
      set -- "$@" "$arg"
      ;;
  esac
done

# exec replaces this shell process with ffmpeg. Remotion's stdio file
# descriptors pass through unchanged — no buffering, no EPIPE.
exec /usr/bin/ffmpeg "$@"

#!/usr/bin/env bash
# limit <seconds> <command>: ends a command that takes too long, with exit code 124.
# macOS has no `timeout`. The command gets its own process group, so what it started ends with it.
limit() {
  perl -e '
    my $seconds = shift; my $pid = fork;
    if (!$pid) { setpgrp(0, 0); exec @ARGV; exit 127 }
    $SIG{ALRM} = sub { kill(-9, $pid); waitpid($pid, 0); exit 124 };
    alarm $seconds; waitpid($pid, 0); exit($? & 127 ? 1 : $? >> 8)' "$@"
}

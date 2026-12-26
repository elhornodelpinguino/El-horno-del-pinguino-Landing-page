#!/bin/bash
S=~/devwork/.projects/apps/horno-landing/design/antojo-motion/3d/film.py
a=$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo); [ $a -lt 1500 ] && { echo "avail $a MB: no lanzo"; exit 3; }
choom -n 1000 -- blender -b --factory-startup -P $S -- "$@" 2>&1 | grep -E 'Error|Traceback|File |FRAME|nothing' | tail -14

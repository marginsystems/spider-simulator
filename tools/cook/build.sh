#!/bin/bash
# Remote machines only. build.sh grip | look <view>... | make
set -e
export CLIPS="m_drink_idle m_drink_drinking m_umbrella_idle_01"; bash tools/cook/fetch.sh /tmp/src; O=.cook-out/build; mkdir -p $O; N=${1:?}; shift
B="blender -b --factory-startup --python-exit-code 1 -P tools/cook/build.py -- /tmp/src $O"
one() { local log=$1; shift; "$@" > $log 2>&1 || { tail -8 $log | cut -c1-600; return 1; }; }
if [ $N = grip ]; then export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1; for g in "$@"; do one $O/grip-${g/ /-}.log $B --grip $g & done; wait; for g in "$@"; do echo "== $g"; grep '^## \(try\|rod\|the rod\|joints\)' $O/grip-${g/ /-}.log; done
elif [ $N = look ]; then
  for v in "$@"; do one $O/$v.log $B $v $KEPT & while [ $(jobs -r | wc -l) -ge 4 ]; do wait -n; done; done; wait
  ffmpeg -v error -y $(for v in "$@"; do echo -i $O/$v.png; done) -filter_complex "$(i=0; for v in "$@"; do printf '[%d]' $i; i=$((i+1)); done)xstack=inputs=$#:grid=${SHEET:-4x2}" $O/sheet.png
else one $O/make.log $B & one $O/phone.log $B --phone & wait -n; wait -n; grep '^##' $O/make.log | tail -20; grep '^## all' $O/phone.log; ls -la $O/*.glb; fi

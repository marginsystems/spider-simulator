#!/bin/bash
# Remote machines only: all pictures as .ktx2, full size into <out>, half size into <out>/phone.
set -e
O=${1:?}; P=/tmp/pictures; mkdir -p $O/phone $P /tmp/cloth; bash tools/cook/fetch.sh /tmp/src & 
command -v toktx > /dev/null || { curl -sfL --retry 3 -o /tmp/ktx.deb https://github.com/KhronosGroup/KTX-Software/releases/download/v4.4.2/KTX-Software-4.4.2-Linux-x86_64.deb; sudo dpkg -i /tmp/ktx.deb > /dev/null; } &
for a in rough_linen denim_fabric_05 wool_boucle polar_fleece; do for m in nor_gl rough $([ $a = wool_boucle ] && echo diff); do f=${a}_${m}_1k.jpg; [ -s /tmp/cloth/$f ] || curl -sfL --retry 3 -o /tmp/cloth/$f https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/$a/$f & done; done; wait
blender -b --factory-startup --python-exit-code 1 -P tools/cook/textures.py -- /tmp/src /tmp/cloth $P > $P/log 2>&1 || { grep -A12 Traceback $P/log; exit 1; }; grep '^##' $P/log
pack() { local n=$1 s=srgb q=235; case $n in *_color) ;; *) s=linear;; esac; case $n in *_rough) q=160;; esac
  toktx --t2 --encode etc1s --clevel 2 --qlevel $q --genmipmap --assign_oetf $s --assign_primaries bt709 $O/$n.ktx2 $P/$n.png; toktx --t2 --encode etc1s --clevel 2 --qlevel $q --scale .5 --genmipmap --assign_oetf $s --assign_primaries bt709 $O/phone/$n.ktx2 $P/$n.png; }
export -f pack; export O P; ls $P/*.png | xargs -n1 basename | sed s/.png// | xargs -P4 -I{} bash -c 'pack {}'
ls -la $O $O/phone | awk '{print $5, $9}'
[ -z "$SHEET" ] || ffmpeg -v error -y $(for v in $SHEET; do echo -i $P/$v.png; done) -filter_complex "$(i=0; for v in $SHEET; do printf '[%d]scale=512:512[s%d];' $i $i; i=$((i+1)); done; i=0; for v in $SHEET; do printf '[s%d]' $i; i=$((i+1)); done)xstack=inputs=$(echo $SHEET | wc -w):grid=4x2" .cook-out/pictures.png

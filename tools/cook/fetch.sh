#!/bin/bash
# The originals, from one fixed commit of Microsoft Rocketbox (MIT). Remote machines only. Usage: fetch.sh <folder>
set -e
RB=https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/0943055db6ec570bcef9f2c8b41c9e5467c808f9
mkdir -p "$1"; cd "$1"
get() { [ -s "$2" ] || curl -sfL --retry 3 -o "$2" "$RB/$1" || { echo "missing: $1" >&2; return 1; }; }
A=Assets/Avatars/Adults/Male_Adult_08
get LICENSE.md LICENSE.md & get $A/Export/Male_Adult_08.fbx body.fbx &
for t in ${TEX:-body_color body_normal body_specular head_color head_normal head_specular opacity_color}; do get "$A/Textures/${PRE:-m014}_$t.tga" $t.tga & done
for c in ${CLIPS:-m_idle_neutral_01 m_idle_look_around_01 m_drink_drinking}; do get Assets/Animations/all_animations_max_motextr_static/$c.max.fbx $c.fbx & done
bad=0; for p in $(jobs -p); do wait "$p" || bad=1; done; exit $bad

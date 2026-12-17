#!/bin/sh
# Applique les migrations, puis charge les données de démonstration fictives
# seulement si la base est vide (jamais d'écrasement d'une base déjà remplie).
set -e
pnpm --filter @nexus/db db:deploy
if pnpm --filter @nexus/db exec tsx scripts/est-vide.ts; then
  pnpm --filter @nexus/db db:seed
else
  echo "Base déjà remplie : données de démonstration non rechargées."
fi

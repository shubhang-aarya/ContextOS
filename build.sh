#!/bin/bash
set -e

# Compile TypeScript
echo "Compiling TypeScript..."
npx tsc

# Copy static assets to dist
echo "Copying static assets..."
cp manifest.json dist/
cp -R icons dist/
mkdir -p dist/sidepanel/components
cp sidepanel/*.html dist/sidepanel/
cp sidepanel/*.css dist/sidepanel/

echo "Build complete! Extension is in dist/"

KomaPaint PWA - PWABuilder ready

PWABuilder needs a LIVE https URL of this folder (it can't read a zip).
1. Upload ALL these files to the ROOT of a GitHub repo (keep icons/, screenshots/, .well-known/).
2. Repo Settings > Pages > Deploy from branch (main, / root). Wait for the green check.
3. Open https://YOURNAME.github.io/REPO/ once and confirm it loads.
4. Paste THAT URL (the .github.io one, NOT github.com/...) into pwabuilder.com.
5. Package for Android/Windows. For Android, upload the generated assetlinks.json
   into .well-known/ (replace the empty []) and redeploy, otherwise Android shows a URL bar.
Bump VERSION in sw.js whenever you update files.

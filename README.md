# alami.dev

Amir Alami’s personal site. The [`cv`](https://github.com/orangevolon/cv) submodule provides the headline and experience entries in `cv/cv.json` and generates the downloadable PDF.

## Preview

```sh
git submodule update --init
./build-site.sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

Open <http://127.0.0.1:8000>. The site build requires Node.js 22+ and uses the CV repo’s PDF export script, which requires Google Chrome on macOS.

## Update the CV

Edit `cv.json` in the CV repo. Once the CV commit is available on GitHub, update the `cv` submodule to that commit and commit the updated submodule pointer in this repo. Run `./build-site.sh` to regenerate the landing page and PDF in `public/` and check that the PDF is one A4 page. Both generated files are git-ignored.

## Deploy

Review the generated PDF for publication before deploying. Run `firebase deploy --only hosting` with an account that has access to the `alami-development` project. Firebase runs the build before uploading `public/`.

# Reading the sources: `scripts/intake.py`

```
python3 <skill>/scripts/intake.py <files or folders> --out <topic>-guide/text [--lang ita+eng]
```

Give the tesseract language of the sources (`ita`, `eng`, `fra`, `deu`, `spa`, `lat`, `grc`, joined with `+`). Folders are read recursively. Phone photos are put in shooting order (EXIF time) when every photo has one, otherwise in natural name order (`IMG_2` before `IMG_10`).

## What it writes

- `pNNN.txt`: one clean page per file, in reading order.
- `all.md`: every page, each under a `## [N] file · p. X` heading (X is the printed page number when it could be read). Read this in chunks of about 3,000 words for the notes.
- `report.tsv`: per page, the method (`text`, `convert`, `ocr`, `ocr-lat`), OCR confidence, word count, printed page number and flag.
- `look/pNNN.jpg`: small greyscale copies of the pages flagged `LOOK`, the only images worth viewing.

## What it does, cheapest first

- PDF pages with a text layer: `pdftotext`, no OCR.
- Scanned PDF pages and photos: ImageMagick straightens, greys and evens out the image two ways, tesseract reads both, and the reading with more confidently read words wins. Pages run in parallel.
- Word, ODT, EPUB, HTML, RTF: pandoc. PowerPoint and Excel: python-pptx and openpyxl, installed on demand.
- Running headers and footers (lines repeated near the top or bottom of many pages, even when OCR reads them slightly differently) and page numbers are removed. Lines split by OCR are joined again.
- The same page shot twice (≥ 90% the same words) is kept once, flagged `DUPLICATE of N`; its page number is used if the kept shot's was unreadable.

## Flags, and what to do

| Flag | Meaning | Do |
|---|---|---|
| `LOOK` | OCR confidence < 60 or < 25 words: probably handwriting, a figure, glare or a dark photo | View `look/pNNN.jpg` and transcribe only what matters, or ask for a new photo |
| `check` | Confidence 60–75: readable, with some wrong words | Read normally and fix obvious errors in the notes |
| missing page numbers | The printed numbers jump (34, 36) | Ask the user for the missing page |

Tell the user in one line: OCR is good on clear photos of printed pages; it is weak on handwriting, glare, shadows and curved pages near the spine.

Tips to pass on when photos come out badly: the page flat and filling the frame, daylight without flash, the phone held parallel to the page, one page per photo.

## When it can't run

- No tesseract: as root on Linux with apt it installs `tesseract-ocr` and the language packs itself. Otherwise it prints the command for the user: `brew install tesseract tesseract-lang` (macOS), `sudo apt install tesseract-ocr tesseract-ocr-ita` (Ubuntu), `winget install UB-Mannheim.TesseractOCR` (Windows). Ask before installing anything on the user's own computer.
- HEIC photos read as empty: convert them (`pip install pillow-heif`, then save as JPG) or ask for JPG.
- Handwritten notes: tesseract reads them poorly. View the `look/` copies, which cost far less than the original photos.

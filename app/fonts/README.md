# Self-hosted site fonts

Poppins (400, 500, 600, 700) and Noto Kufi Arabic (variable 100–900) are the existing site families. Readex Pro (variable 160–700) and Amiri (400) joined them after a production deploy failed on 2026-12-26: they were still loaded through `next/font/google`, which downloads the font at build time, and the build died on `module-not-found` for the generated readex_pro module CSS. Nothing in the site had changed — the same commit had already built fine as a preview minutes earlier. With every family self-hosted, no build depends on Google's servers any more.

Files come from the official google/fonts repository, distributed under the adjacent SIL Open Font License files. They were converted losslessly from TTF to WOFF2 with fontTools (no glyph subsetting). This removes build-time network access and the Next font loader failure on extensionless Google Fonts URLs.

Readex Pro keeps its two axes; `HEXP` stays at its default of 0, which is the shape Google served for the weights the site uses. Coverage was checked after conversion for Arabic letters, marks and Arabic-Indic digits, the ornate parentheses used around verses, and the Latin diacritics the site's eight locales need (Turkish ş ğ İ ı among them).

## Sources and checksums

- Poppins-Regular.woff2
  - Source: https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-Regular.ttf
  - Source TTF SHA-256: 7e65201e9b79159e2300267cc885e16c8dcef2424cdfa09a29bfb0980a94a7ba
  - WOFF2 SHA-256: f8cf66763a4c829064af57c05f322af874b05923629e96b8144c02b1eb4ce37b
- Poppins-Medium.woff2
  - Source: https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-Medium.ttf
  - Source TTF SHA-256: 90373e7d838d32468438fc3e152dca0bdb12edcab99ea639f158790b1ba1fd05
  - WOFF2 SHA-256: 53adcec82607c645b65fc7a4a6b4f7c1b256f74e158397b703a0d75f9d4f9c74
- Poppins-SemiBold.woff2
  - Source: https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-SemiBold.ttf
  - Source TTF SHA-256: d3bf1bdaf0550e83da9ac0b1d1d9fe6db086835a83aa28578e609a394b9a0286
  - WOFF2 SHA-256: 789272fcccdc7d24e4d4917bce9b75304faa7d47d1bbe87557698cf20e7fad1d
- Poppins-Bold.woff2
  - Source: https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-Bold.ttf
  - Source TTF SHA-256: 983676516167748b74de6f4771fb384c664fd913acb8b471122ecacf5da5ea6c
  - WOFF2 SHA-256: b074e0b223ba3f5488b426c25623f6510db6eff367a6a421b45c053cf73c1ab0
- NotoKufiArabic-Variable.woff2
  - Source: https://raw.githubusercontent.com/google/fonts/main/ofl/notokufiarabic/NotoKufiArabic%5Bwght%5D.ttf
  - Source TTF SHA-256: 494f6b61469d7a02a2d63f0fc4930bb007388d8cfe551de5eb98354e100889f3
  - WOFF2 SHA-256: 1481a2fb730f5120e600b7d84c8e25feaa742a3ad6c2977991953528956401d5
- ReadexPro-Variable.woff2
  - Source: https://raw.githubusercontent.com/google/fonts/main/ofl/readexpro/ReadexPro%5BHEXP,wght%5D.ttf
  - Source TTF SHA-256: 268bba7e1e8f3b14d798b3fb0e40ebaa3fc39308c9ac0020e2faf6df181cc30e
  - WOFF2 SHA-256: 6c06bb13921db20ae97321d1c96e10d0c14939de39194588c61a216a3610f353
- Amiri-Regular.woff2
  - Source: https://raw.githubusercontent.com/google/fonts/main/ofl/amiri/Amiri-Regular.ttf
  - Source TTF SHA-256: ab391c4147d054c48976e98322ad0eefe1427aa0e0502a12a4c75d80a70cfcd7
  - WOFF2 SHA-256: 6c76ab27cdb086d9c3ceca362ae6150bc8fd5c9b7dd21e09cca626eada2e8ca8
- poppins-OFL.txt: https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/OFL.txt
- notokufiarabic-OFL.txt: https://raw.githubusercontent.com/google/fonts/main/ofl/notokufiarabic/OFL.txt
- readexpro-OFL.txt: https://raw.githubusercontent.com/google/fonts/main/ofl/readexpro/OFL.txt
- amiri-OFL.txt: https://raw.githubusercontent.com/google/fonts/main/ofl/amiri/OFL.txt

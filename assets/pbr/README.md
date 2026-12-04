# PBR material assets (Phase 1 / Batch 2)

All textures are locally hosted 1K JPG map sets from Poly Haven. Poly Haven assets are licensed **CC0 1.0** (https://polyhaven.com/license): commercial use is allowed, attribution is not required, and these textures are not claimed as original ZKR Atelier work. Credit to Poly Haven is appreciated.

## floor_tiles_02 (concrete / stone floor category)

- **Source:** https://polyhaven.com/a/floor_tiles_02
- **API record:** https://api.polyhaven.com/files/floor_tiles_02
- **Format / resolution:** JPG, 1K, seamless PBR tile set.
- **Maps:** `diff` (sRGB colour), `nor_gl` (OpenGL normal), `rough` (roughness), `ao` (ambient occlusion).

| File | Bytes | MD5 | SHA-256 |
|---|---:|---|---|
| `floor_tiles_02_diff_1k.jpg` | 354550 | `32de1779b8ddba55ad62df8d014264cd` | `05988D474ECB1F9CD48E65D978DB88212252EF8B5AF8ED3833395C1F86B2B469` |
| `floor_tiles_02_nor_gl_1k.jpg` | 156697 | `0018f27bf5486fcf939232dff86dc68e` | `5CE11F7E5F12A1D61588F226A79E27EB8B57B95D2F95D1D6CBDE613110696669` |
| `floor_tiles_02_rough_1k.jpg` | 304724 | `e32ffaaa6a49f4403af466c33f606fa2` | `D4DD1404057206E2E22EEA4D2DE6B6C7B562EC0636B5D25887397AA7C94EC567` |
| `floor_tiles_02_ao_1k.jpg` | 363033 | `962a716ac290d3ea6cd6d7c3f3a98f46` | `A467E79CBA80C580E570BAF35F222223C9D38C333667876AB5785FAC86BDF2C5` |

## oak_veneer_01 (warm wood category)

- **Source:** https://polyhaven.com/a/oak_veneer_01
- **API record:** https://api.polyhaven.com/files/oak_veneer_01
- **Format / resolution:** JPG, 1K, seamless veneer PBR set.
- **Maps:** `diff` (sRGB colour), `nor_gl` (OpenGL normal), `rough` (roughness), `ao` (ambient occlusion).

| File | Bytes | MD5 | SHA-256 |
|---|---:|---|---|
| `oak_veneer_01_diff_1k.jpg` | 641756 | `39a99df4e328d62d74f3122722a64a95` | `C14681F72F59F17BFF568CAE7A837641443B607B899F0C279CD64A5638F877A7` |
| `oak_veneer_01_nor_gl_1k.jpg` | 484844 | `d05406f5fdaf51f0d7b115b35d9af1b7` | `1297ACF7B4476D5CCD83CC8B27BE96AA6110F7A9C3A40BE0BD767BF81B17DB01` |
| `oak_veneer_01_rough_1k.jpg` | 865194 | `a19b44176a078b9ae93314133848c9aa` | `CA2AF5649B628EF05F196793D68CDCA874C12CEB6E9AE566976546D9DD5A2604` |
| `oak_veneer_01_ao_1k.jpg` | 437549 | `5b4c6d4315985713cc2270c8573da06c` | `BFC4E2BE0A6828B1A9AC241F806EC0BD86F88C3EC87FA3EA9FBC9EEECFE60AA8` |

Total payload: approximately 3.6 MB across eight 1K JPG files.

Color management: `diff` maps are loaded with `SRGBColorSpace`; `nor_gl`, `rough` and `ao` remain in linear/no-colour space. Maps tile with `RepeatWrapping` (stone repeat 2×2, wood repeat 2×2) and use anisotropy 4 where supported.

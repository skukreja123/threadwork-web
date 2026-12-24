# Garment models

Put one `.glb` file per product here and list it in `models.json`. Products without a model use the
generated 3D shirt, so you can add them one at a time.

```json
{
  "tee": "tee.glb",
  "tee-long": "tee-long.glb",
  "polo": "polo.glb",
  "polo-long": "polo-long.glb",
  "drop": "drop.glb",
  "drop-long": "drop-long.glb",
  "hoodie": "hoodie.glb",
  "wtop": "wtop.glb"
}
```

The names on the left are the product types from the admin portal; `-long` is the full-sleeve version.

## What each model needs

- **Format:** `.glb` (glTF binary). Most stores offer it; Blender exports it (File → Export → glTF 2.0).
- **Facing the front:** the garment's front looks toward +Z (the glTF default), upright, no person or hanger.
- **Shape:** laid as it would be photographed: short sleeves out, long sleeves hanging down.
- **One garment only:** no floor, background or extra objects. Several parts (body, collar, buttons) are fine.
- **Neutral colour:** white or light grey fabric, so any colour can be put on it. Baked shading and folds in
  the texture are welcome; they are kept.
- **Size:** under about 5 MB and 50,000 triangles, so it loads quickly on phones.
- **Licence:** one that allows use on a commercial website.

The studio measures each model's shoulders, hem and body width from the front and the back, the same way it
measures product photos, so pictures land in the same place on the model, the photos and the order sheet.

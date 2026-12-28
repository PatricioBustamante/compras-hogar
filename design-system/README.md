# Design system

Tokens, CSS components and icons for web apps, following Apple's [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/). It works in any HTML project and does not depend on a framework or on any other folder.

## Use it in another project

1. Copy this whole folder, or just `dist/system.css`.
2. Link it: `<link rel="stylesheet" href="system.css">`.
3. Use the classes, which all start with `ds-`. Every component in `guide.html` comes with code to copy.

To start from a complete screen, copy `examples/template.html`.

In React, Vue or any other framework, import the same CSS and use the same classes. The files in `tokens/` follow the Design Tokens Community Group format, so tools that support it can read them.

## Adapt it to a brand

Redefine the variables in your project, after linking the system. Do not edit this folder:

```css
:root {
  --ds-color-action: #6d28d9;
  --ds-color-action-text: light-dark(#6d28d9, #c4b5fd);
}
```

## Light and dark

The system follows the device. To force a theme, set `<html data-theme="light">` or `<html data-theme="dark">`.

## Folders

| Folder or file | Contents |
|---|---|
| `guide.html` | Colors, type, icons and components, to open in a browser |
| `dist/system.css` | The whole system in one file, ready to use |
| `tokens/` | `base.json` (shared values), `light.json` and `dark.json` |
| `css/` | `base.css` (page defaults) and `components.css`. `tokens.css` is generated |
| `icons/` | Original SVG icons |
| `examples/` | Starter template |
| `src/` | Source of the guide |

## Change the system

Edit `tokens/`, `css/`, `icons/` or `src/`, bump the version in `package.json` and run `node build.js`. Do not edit `dist/`, `css/tokens.css` or `guide.html`: they are generated.

Components only use tokens named after their role, such as `action` or `danger`. Do not add names or rules from a specific project here; those belong in the project that uses the system.

## Requirements

It uses `light-dark()`, `:has()` and `<dialog>`, available in current browsers and on iPhone since iOS 17.5.

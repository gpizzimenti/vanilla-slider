// Minifies the library into its .min.js sibling.
// src/domUtils and src/polyfills are vendored with their own .min.js files and are not rebuilt here.
// Usage: npm run build
import { readFile, writeFile } from "node:fs/promises";
import { minify } from "terser";

const FILES = ["src/vanilla-slider/vanilla-slider.js"];

for (const file of FILES) {
	const source = await readFile(file, "utf8");
	const { code } = await minify(source, {
		module: true,
		compress: true,
		mangle: true,
		format: { comments: /^!/ }, // keep /*! license banners */
	});
	const out = file.replace(/\.js$/, ".min.js");
	await writeFile(out, `${code}\n`);
	console.log(`${out}  ${(code.length / 1024).toFixed(1)} KB`);
}

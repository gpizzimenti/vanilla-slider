// Run by `npm version <patch|minor|major|x.y.z>` (the "version" script), after package.json
// has been bumped and before the release commit and tag are created. It writes the new
// version everywhere it appears and turns the CHANGELOG "Unreleased" section into a release.
import { readFile, writeFile } from "node:fs/promises";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
const today = new Date().toISOString().slice(0, 10);
const SEMVER = String.raw`\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?`;

async function update(file, replacements) {
	let text = await readFile(file, "utf8");
	for (const [pattern, replacement, required] of replacements) {
		if (required && !pattern.test(text)) {
			throw new Error(`${file}: pattern not found: ${pattern}`);
		}
		text = text.replace(pattern, replacement);
	}
	await writeFile(file, text);
	console.log(`${file} -> ${version}`);
}

await update("src/vanilla-slider/vanilla-slider.js", [
	[new RegExp(`export const VERSION = "${SEMVER}";`), `export const VERSION = "${version}";`, true],
	[new RegExp(`/\\*! vanilla-slider v${SEMVER} `), `/*! vanilla-slider v${version} `, true],
]);

await update("README.md", [
	[new RegExp(`^Version: ${SEMVER},`, "m"), `Version: ${version},`, true],
	[new RegExp(`vanilla-slider@${SEMVER}/`, "g"), `vanilla-slider@${version}/`, false],
]);

await update("CHANGELOG.md", [
	[
		/^## \[Unreleased\]\n/m,
		`## [Unreleased]\n\n## [${version}] - ${today}\n`,
		true,
	],
	[
		/^\[Unreleased\]: (.+)\/compare\/v[^.]+\.[^.]+\.[^.]+\.\.\.HEAD$/m,
		`[Unreleased]: $1/compare/v${version}...HEAD\n[${version}]: $1/releases/tag/v${version}`,
		false,
	],
]);

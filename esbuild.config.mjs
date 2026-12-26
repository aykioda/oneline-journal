import esbuild from "esbuild";

const watch = process.argv.includes("--watch");
const ctx = await esbuild.context({
	entryPoints: ["src/main.ts"],
	bundle: true,
	external: ["obsidian", "electron"],
	format: "cjs",
	target: "es2021",
	outfile: "main.js",
	sourcemap: watch ? "inline" : false,
});
if (watch) await ctx.watch();
else {
	await ctx.rebuild();
	await ctx.dispose();
}

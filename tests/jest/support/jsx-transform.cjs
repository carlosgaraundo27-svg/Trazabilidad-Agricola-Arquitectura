let viteModulePromise;

module.exports = {
  async processAsync(sourceText, sourcePath) {
    viteModulePromise ??= import("vite");
    const { transformWithOxc } = await viteModulePromise;
    const result = await transformWithOxc(sourceText, sourcePath, {
      lang: "jsx",
      sourcemap: true,
      jsx: { runtime: "classic" },
    });
    return {
      code: result.code,
      map: result.map,
    };
  },
};

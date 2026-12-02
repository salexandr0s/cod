require("./compileCache.cjs");
if (process.argv.includes("--fieldpane-pet")) require("./pets/PetCompanion.cjs");
else require("./main.cjs");

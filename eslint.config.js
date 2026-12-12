import parser from "@typescript-eslint/parser";

export default [
  { ignores: ["dist/**", "coverage/**", "**/.*/**"] },
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: { parser },
    rules: {
      "eqeqeq": "error",
      "no-constant-binary-expression": "error",
      "no-duplicate-imports": ["error", { allowSeparateTypeImports: true }],
      "no-fallthrough": "error",
      "no-trailing-spaces": "error",
      "no-unreachable": "error",
      "no-unsafe-finally": "error",
      "prefer-const": "error",
      "semi": ["error", "always"],
    },
  },
  {
    files: ["src/modules/*/{services,models}/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{
          group: ["fs", "fs/*", "node:fs", "node:fs/*", "child_process", "node:child_process"],
          message: "Move filesystem and process access into a repository.",
        }],
      }],
    },
  },
];

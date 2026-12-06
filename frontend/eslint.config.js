// ESLint بإعداد بسيط: recommended + Vue essential. التنسيق على Prettier.
import js from "@eslint/js";
import globals from "globals";
import vue from "eslint-plugin-vue";
import prettier from "eslint-config-prettier";

export default [
  { ignores: ["node_modules/**", "dist/**"] },
  js.configs.recommended,
  ...vue.configs["flat/essential"],
  {
    files: ["**/*.{js,vue}"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: { ...globals.browser, ...globals.node } },
    rules: {
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none", ignoreRestSiblings: true }],
      "no-empty": ["error", { allowEmptyCatch: true }], // try/catch حوالين localStorage مقصود
      "vue/multi-word-component-names": "off",
    },
  },
  prettier,
];

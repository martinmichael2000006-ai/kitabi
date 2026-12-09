<script setup>
/* <div id="toast"> بالظبط. عمدًا من غير أي binding: KU.toast() في core.js بيكتب فيه مباشرة (innerHTML / hidden / className)
   وVue ما يلمسهوش. الصفحات الجديدة تنادي toast() من ./legacyBridge.js. */
</script>

<template>
  <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
</template>

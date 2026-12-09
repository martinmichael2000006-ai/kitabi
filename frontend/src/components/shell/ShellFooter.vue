<script setup>
/* نفس <footer> في index.html. زرار اللغة (.js-lang) من غير handler: settings.js الأصلي بيمسكه بالـ event delegation على document
   وبيفتح مودال الإعدادات. privacy.html / terms.html مطلقين (/) لأن النسبي بيتكسر في المسارات العميقة زي /book/12. */
import { useI18n } from '../../i18n/index.js';
import { FOOT_NAV } from './shellLogic.js';
import { useShellNav } from './nav.js';

const { t } = useI18n();
const { go } = useShellNav();
</script>

<template>
  <footer>
    <div class="wrap foot">
      <div><b class="logo-sm">كتابي</b><p class="muted" data-i18n="footer.tag">{{ t('footer.tag') }}</p></div>
      <div class="foot-links">
        <a v-for="n in FOOT_NAV" :key="n.id" :href="'#' + n.id" :data-i18n="n.key" @click="go($event, '#' + n.id)">{{ t(n.key) }}</a>
      </div>
      <div class="foot-links">
        <a href="/privacy.html" data-i18n="footer.privacy">{{ t('footer.privacy') }}</a>
        <a href="/terms.html" data-i18n="footer.terms">{{ t('footer.terms') }}</a>
        <button type="button" class="linkbtn js-lang"><span data-i18n="settings.language">{{ t('settings.language') }}</span></button>
      </div>
    </div>
  </footer>
</template>

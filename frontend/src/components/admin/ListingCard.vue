<script setup>
/* كارت عرض بيع واحد (listingCard في ../admin.js) + أفعاله: صور، تعديل، موافقة/رفض/إلغاء نشر، "اتسلّم من البايع".
   بعد أي تعديل بيطلع حدث changed عشان القايمة تتحمّل تاني. */
import { ref } from 'vue';
import AdminModal from './AdminModal.vue';
import ListingEditModal from './ListingEditModal.vue';
import AdminIcon from './AdminIcon.vue';
import { safeImg, telLink } from './adminQuery.js';
import { toast } from './adminState.js';
import { useAdminEnv } from './adminEnv.js';

const props = defineProps({ l: { type: Object, required: true } });
const emit = defineEmits(['changed']);
const env = useAdminEnv();
const { t, ago, money, data, lookups } = env;

const edit = ref(false);
const photos = ref(null); // { a, c } لو نافذة الصور مفتوحة
const fail = (x) => toast(env.friendly(x), { kind: 'err' });
const thumb = () => safeImg(props.l.thumb_url || props.l.thumb); // القديمة thumb (base64) والجديدة thumb_url (Cloudinary)

function setStatus(st) { data.listingUpdate(props.l.id, st).then(() => { toast(t('profile.saved')); emit('changed', true); }).catch(fail); }
function showPhotos() {
  const l = props.l;
  (l.photo_url ? Promise.resolve({ photo: l.photo_url, photo2: l.photo2_url }) : data.photos(l.id))
    .then((p) => { photos.value = { a: safeImg(p.photo), c: safeImg(p.photo2) }; }).catch(fail);
}
function picked(e) { data.listingUpdate(props.l.id, null, e.target.checked).then(() => toast(t('profile.saved'))).catch(fail); }
function saved() { toast(t('profile.saved')); emit('changed', false, true); }
</script>

<template>
  <article class="ocard" :data-lid="l.id">
    <div class="lc"><span><img v-if="thumb()" :src="thumb()" alt="" style="width:100px;aspect-ratio:5/7;object-fit:cover;border-radius:6px"></span><div style="display:grid;gap:.4rem"><header><h3 style="margin:0" dir="auto">{{ l.title }} <span :class="'statpill ' + l.status">{{ t('lst.' + l.status) }}</span></h3><b>{{ money(l.price) }}</b></header>
      <p class="muted" style="margin:0" dir="auto">{{ l.author || '' }} · {{ lookups.condName(l.cond) }} · {{ lookups.catName(l.category) }}</p><p v-if="l.descr" style="margin:0" dir="auto">{{ l.descr }}</p>
      <p class="muted" style="margin:0">{{ l.seller_name }} · <a :href="telLink(l.seller_phone)">{{ l.seller_phone }}</a> · {{ l.seller_gov }} · {{ l.seller_address }} · {{ ago(l.created_at) }}</p>
      <div class="row"><button type="button" class="btn g sm" data-photos @click="showPhotos">{{ t('adm.photos') }}</button><button v-if="l.status !== 'sold'" type="button" class="btn g sm" data-edit @click="edit = true"><AdminIcon name="edit" />{{ t('com.edit') }}</button><template v-if="l.status === 'pending'"><button type="button" class="btn sm" data-ls="approved" @click="setStatus('approved')">{{ t('adm.approve') }}</button><button type="button" class="btn g sm danger-o" data-ls="rejected" @click="setStatus('rejected')">{{ t('adm.reject') }}</button></template><button v-if="l.status === 'approved'" type="button" class="btn g sm" data-ls="rejected" @click="setStatus('rejected')">{{ t('adm.unpublish') }}</button><button v-if="l.status === 'rejected'" type="button" class="btn g sm" data-ls="approved" @click="setStatus('approved')">{{ t('adm.approve') }}</button><label v-if="l.status === 'reserved' || l.status === 'sold'" class="chk" style="display:flex;gap:.4rem;align-items:center"><input type="checkbox" data-picked :checked="!!l.picked_up" @change="picked"> {{ t('adm.pickedUp') }}</label></div></div></div>
    <ListingEditModal v-if="edit" :l="l" @saved="saved" @close="edit = false" />
    <AdminModal v-if="photos" :title="l.title" wide @close="photos = null"><img v-if="photos.a" :src="photos.a" alt="" style="max-width:100%;border-radius:10px"><img v-if="photos.c" :src="photos.c" alt="" style="max-width:100%;border-radius:10px"><p v-if="!photos.a && !photos.c" class="empty">—</p></AdminModal>
  </article>
</template>

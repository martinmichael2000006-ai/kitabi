/* كتابي: بديل kitabi_log للـ API (الدالة دي بتعتمد على auth.uid() وده null بمفتاح service_role).
   بيكتب في kitabi_audit بنفس الأعمدة. الفشل هنا بيتسجّل في اللوج بس ومبيوقّعش العملية. */
export async function logAudit({ db, logger = console }, user, action, target, meta) {
  try {
    const { error } = await db().from('kitabi_audit').insert({
      actor: user.id,
      actor_email: user.email ?? null,
      action,
      target: target == null ? null : String(target),
      meta: meta ?? null,
    });
    if (error) throw new Error(error.message);
  } catch (err) {
    logger.error(`[audit] فشل تسجيل ${action} ${target}`, err);
  }
}

/** True below the width where the desktop rail stacks away (docs/UI.md: about 900px). */
export function useIsPhone() {
  const phone = ref(false)
  onMounted(() => {
    const mq = window.matchMedia('(max-width: 899px)')
    const update = () => (phone.value = mq.matches)
    update()
    mq.addEventListener('change', update)
    onBeforeUnmount(() => mq.removeEventListener('change', update))
  })
  return phone
}

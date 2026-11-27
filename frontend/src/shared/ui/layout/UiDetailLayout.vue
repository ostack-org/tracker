<!-- A record's page: its content, and a details column that moves below on narrow screens. -->
<template>
  <div class="flex h-full min-h-0 max-lg:flex-col max-lg:overflow-y-auto">
    <div
      class="flex min-w-0 flex-1 flex-col overflow-y-auto px-6 pb-6 pt-5 max-lg:overflow-visible max-sm:px-4"
    >
      <slot />
    </div>
    <aside
      class="w-[380px] shrink-0 overflow-y-auto border-l border-border px-6 py-6 text-sm max-lg:w-full max-lg:overflow-visible max-lg:border-l-0 max-lg:border-t max-sm:px-4"
    >
      <slot name="aside" />
    </aside>
    <slot name="dialogs" />
  </div>
</template>

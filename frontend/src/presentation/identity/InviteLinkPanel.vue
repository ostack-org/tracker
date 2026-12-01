<script setup lang="ts">
// Making, copying and revoking an organization's invite link.
import { Check, Copy, Link2 } from 'lucide-vue-next';
import { UiButton, UiErrorBanner, askToConfirm } from '@/shared/ui';
import { useInviteLink } from '@/application/identity';
import { useCopyText } from '@/shared/composables/useClipboard';
import { dateTime } from '@/shared/lib/format';

const props = defineProps<{ org: string }>();
const { live, url, create, revoke, error } = useInviteLink(() => props.org);
const { copied, copy } = useCopyText();
async function regenerate() {
  if (
    !live.data.value ||
    (await askToConfirm({
      title: 'Make a new link?',
      message: 'The current one stops working.',
      action: 'Make a new link',
    }))
  )
    create.mutate();
}
</script>

<template>
  <div class="card">
    <UiErrorBanner v-if="error" class="mb-3" @dismiss="error = ''">{{ error }}</UiErrorBanner>

    <template v-if="url">
      <label class="field-label" for="invite-url">Invite link</label>
      <div class="flex gap-2">
        <input
          id="invite-url"
          :value="url"
          readonly
          class="input min-w-0 flex-1 font-mono text-xs"
          @focus="($event.target as HTMLInputElement).select()"
        />
        <UiButton variant="primary" @click="copy(url)">
          <component :is="copied ? Check : Copy" :size="16" />
          {{ copied ? 'Copied' : 'Copy' }}
        </UiButton>
      </div>
      <p class="mt-2 text-xs text-subtle">
        Anyone with this link can join as a member until
        {{ dateTime(live.data.value?.expires_at ?? '') }}. It’s shown only now, so copy it before
        you leave.
      </p>
    </template>
    <p v-else-if="live.data.value" class="text-sm text-subtle">
      {{ live.data.value.created_by_name }} made a link that works until
      {{ dateTime(live.data.value.expires_at) }}. Its address was shown once; make a new link to get
      one to copy.
    </p>
    <p v-else class="text-sm text-subtle">
      There’s no live link. A new link lets anyone who opens it within 24 hours join as a member.
    </p>

    <div class="mt-3 flex flex-wrap gap-2">
      <UiButton
        :variant="url ? 'neutral' : 'primary'"
        :disabled="create.isPending.value"
        @click="regenerate"
        ><Link2 :size="16" />
        {{ live.data.value ? 'Make a new link' : 'Make an invite link' }}</UiButton
      >
      <UiButton
        v-if="live.data.value"
        variant="subtle"
        :disabled="revoke.isPending.value"
        @click="revoke.mutate()"
        >Revoke</UiButton
      >
    </div>
  </div>
</template>

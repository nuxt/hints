<script setup lang="ts">
import { openInEditor, useHintsRpc } from '../composables/devtools'
import { SERVER_RPC_NAMES } from '../../../src/runtime/core/rpc-types'

definePageMeta({
  title: 'Component Lazy Load',
  middleware: 'feature-gate',
  feature: 'lazyLoad',
})

const nuxtApp = useNuxtApp()
const rpc = useHintsRpc()

const entries = computed(() =>
  nuxtApp.$lazyLoadHints.value.filter(
    e => e.state.directImports.some(i => !i.rendered),
  ),
)

async function dismiss(id: string) {
  await rpc.value?.call(SERVER_RPC_NAMES.clearLazyLoadHint, id)
}
</script>

<template>
  <div
    grid
    gap-4
    p-4
  >
    <Tip type="info">
      These components are statically imported but were not rendered during SSR or initial hydration. Consider using
      the <code>Lazy</code> prefix or <code>defineAsyncComponent</code> to reduce the initial bundle size.
    </Tip>

    <template v-if="entries.length > 0">
      <Card
        v-for="entry in entries"
        :key="entry.id"
        class="p4"
      >
        <header class="flex items-center justify-between">
          <span class="text-sm font-semibold">{{ entry.route }}</span>
          <Button
            title="Remove"
            size="small"
            quaternary
            @click="dismiss(entry.id)"
          >
            <Icon
              name="material-symbols:delete-outline"
              class="text-lg"
            />
          </Button>
        </header>
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-neutral-200 dark:border-neutral-700 text-left text-neutral-500 dark:text-neutral-400">
              <th class="pb-2 font-medium">
                Component
              </th>
              <th class="pb-2 font-medium">
                Import Source
              </th>
              <th class="pb-2 font-medium">
                Imported By
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="imp in entry.state.directImports.filter(i => !i.rendered)"
              :key="imp.componentName"
              class="border-b border-neutral-100 dark:border-neutral-800 last:border-b-0"
            >
              <td class="py-2">
                <code class="text-xs bg-neutral-100 dark:bg-neutral-800 px-1.5 py-0.5 rounded">
                  {{ imp.componentName }}
                </code>
                <span class="text-xs text-neutral-400 ml-1">→ Lazy{{ imp.componentName }}</span>
              </td>
              <td class="py-2 text-xs text-neutral-500 dark:text-neutral-400 truncate max-w-48">
                <button
                  type="button"
                  title="open in editor"
                  class="cursor-pointer text-inherit underline bg-transparent border-0 p-0"
                  @click="openInEditor(imp.importSource)"
                >
                  {{ imp.importSource }}
                </button>
              </td>
              <td class="py-2 text-xs text-neutral-500 dark:text-neutral-400 truncate max-w-48">
                <button
                  type="button"
                  title="open in editor"
                  class="cursor-pointer text-inherit underline bg-transparent border-0 p-0"
                  @click="openInEditor(imp.importedBy)"
                >
                  {{ imp.importedBy }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </Card>
    </template>

    <div
      v-else
      class="text-neutral-500 dark:text-neutral-400"
    >
      No lazy-load suggestions found. Navigate pages in your app to collect data.
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({
  title: 'HTML Validate',
  middleware: 'feature-gate',
  feature: 'htmlValidate',
})

const reports = useNuxtApp().$htmlValidateReports
</script>

<template>
  <div
    grid
    gap-4
    p-4
  >
    <template v-if="reports.length > 0">
      <HtmlValidateIssue
        v-for="report in reports"
        :key="report.id"
        :report="report"
      />
    </template>

    <div
      v-else
      class="text-neutral-500 dark:text-neutral-400"
    >
      No HTML validation issues found. Render some pages server-side and refresh this page to see results.
    </div>
  </div>
</template>

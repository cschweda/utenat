<script setup lang="ts">
// Status and severity are data attributes, not classes: "fixed" is also a Tailwind utility (position: fixed).
import type { Audit } from '../../core/audits.ts'

/** One audit on the Security page: what was looked at, each finding with its fix, and what held up. */
defineProps<{ audit: Audit, repo: string, when: string }>()
</script>

<template>
  <div class="ab">
    <p class="mono">{{ when }} · {{ audit.method }}</p>
    <p>{{ audit.summary }}</p>
    <p class="mono">Scope: {{ audit.scope }}</p>
    <ol v-if="audit.findings.length" class="findings">
      <li v-for="f in audit.findings" :key="f.id" class="finding">
        <div class="fhead">
          <span class="sev" :data-severity="f.severity">{{ f.severity }}</span>
          <strong>{{ f.id }} · {{ f.title }}</strong>
          <span class="status" :data-status="f.status">{{ f.status }}<template v-if="f.ref"> · <a :href="`${repo}/commit/${f.ref}`" target="_blank" rel="noopener noreferrer">{{ f.ref }}</a></template></span>
        </div>
        <dl>
          <dt>Issue</dt><dd>{{ f.issue }}</dd>
          <dt>Fix</dt><dd>{{ f.fix }}</dd>
        </dl>
      </li>
    </ol>
    <template v-if="audit.verified.length">
      <p class="mono">Checked and held up</p>
      <ul class="held">
        <li v-for="v in audit.verified" :key="v">{{ v }}</li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.ab { display: flex; flex-direction: column; gap: var(--s3); width: 100%; }
.ab p { margin: 0; line-height: 1.55; }
.mono { font-family: var(--mono); font-size: 12px; color: var(--mu); }
.findings { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.finding { border-top: var(--rule-w) solid var(--ru); padding: var(--s3) 0; display: flex; flex-direction: column; gap: 8px; }
.fhead { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 6px 10px; align-items: baseline; }
.sev { font-family: var(--mono); font-size: 11px; text-transform: uppercase; letter-spacing: .06em; padding: 2px 6px; border: var(--rule-w) solid var(--ol); }
.sev[data-severity="critical"], .sev[data-severity="high"] { background: var(--fg); color: var(--bg); border-color: var(--fg); }
.sev[data-severity="medium"] { border-color: var(--fg); }
.status { white-space: nowrap; font-family: var(--mono); font-size: 12px; color: var(--mu); }
.status[data-status="fixed"]::before { content: "✓ "; }
.status a { color: var(--fg); }
dl { margin: 0; display: grid; grid-template-columns: 4rem minmax(0, 1fr); gap: 4px 12px; font-size: 15px; line-height: 1.5; }
dt { font-family: var(--mono); font-size: 12px; color: var(--mu); padding-top: 3px; }
dd { margin: 0; }
.held { margin: 0; padding-left: 1.2em; font-size: 15px; line-height: 1.5; color: var(--mu); }
@media (max-width: 600px) { .fhead { grid-template-columns: auto minmax(0, 1fr); } .status { grid-column: 2; } }
</style>

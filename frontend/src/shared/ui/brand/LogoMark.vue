<script setup lang="ts">
// The ostack mark: the ring of the logo on its own. It takes the text colour,
// so it reads on light and dark themes alike.
import { useId } from 'vue';

withDefaults(defineProps<{ size?: number }>(), { size: 24 });
const maskId = `${useId()}-ring`;
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 74 74" fill="currentColor" aria-hidden="true">
    <defs>
      <mask
        :id="maskId"
        style="mask-type: alpha"
        maskUnits="userSpaceOnUse"
        x="0"
        y="0"
        width="74"
        height="74"
      >
        <path
          d="M54 37C54 27.6112 46.3888 20 37 20C27.6112 20 20 27.6112 20 37C20 46.3888 27.6112 54 37 54V74C16.5655 74 0 57.4345 0 37C0 16.5655 16.5655 0 37 0C57.4345 0 74 16.5655 74 37C74 57.4345 57.4345 74 37 74V54C46.3888 54 54 46.3888 54 37Z"
          fill="currentColor"
        />
      </mask>
    </defs>
    <g :mask="`url(#${maskId})`">
      <path
        d="M66 -15V15C60.8433 15 53.233 15 46.2617 15C46.6511 15.1886 47.0484 15.3801 47.4531 15.5771C51.0188 17.3134 55.2329 19.4207 58.9824 21.8584C66.4058 26.6845 72.8262 33.2443 74.752 42.2852C76.6954 51.409 73.1973 59.0071 70.0625 63.832C65.2164 71.2909 58.0477 74.732 51.7588 76.3271C45.7895 77.8412 39.4221 78 34.3076 78H7V48H34.3076C38.4596 48 41.3062 47.8325 43.3203 47.4727C43.1074 47.3249 42.878 47.1704 42.6309 47.0098C40.5957 45.6866 37.8851 44.2861 34.3193 42.5498C31.059 40.9623 26.8661 38.9943 23.1494 36.9629C19.4841 34.9596 15.0571 32.2596 11.4219 28.665C7.68532 24.9703 3.55666 19.0694 3.55664 11.0098C3.55664 6.58643 4.38095 1.88958 6.81836 -2.4502C9.34685 -6.95197 12.9977 -9.97488 16.8096 -11.8545C23.3737 -15.0912 30.8555 -15 34.3076 -15H66Z"
      />
    </g>
  </svg>
</template>

import { useRoute, useRouter } from 'vue-router';

/** The open work item lives in the `issue` query parameter, over any page. */
export function useIssueLink() {
  const route = useRoute(),
    router = useRouter();
  const at = (issue: string | undefined) => ({ query: { ...route.query, issue } });
  return {
    openIssue: (key: string) => router.push(at(key)),
    swapIssue: (key: string) => router.replace(at(key)),
    closeIssue: () => router.replace(at(undefined)),
  };
}

import { unstable_rethrow } from "next/navigation";
import { LoadError, loadErrorDetail, loadErrorMessage } from "@/components/LoadError";

export function pageLoadError(error: unknown) {
  unstable_rethrow(error);
  console.error(error);
  return <LoadError message={loadErrorMessage(error)} detail={loadErrorDetail(error)} />;
}

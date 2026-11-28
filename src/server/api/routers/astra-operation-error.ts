import { TRPCError } from "@trpc/server";
import { AstraRequestError } from "~/lib/astra/client";
import { describeOperationFailure } from "~/lib/astra/operations-messages";

type TrpcErrorCode = ConstructorParameters<typeof TRPCError>[0]["code"];

export function operationErrorCode(status: number): TrpcErrorCode {
  switch (status) {
    case 400:
    case 422:
      return "BAD_REQUEST";
    case 401:
      return "UNAUTHORIZED";
    case 403:
      return "FORBIDDEN";
    case 404:
      return "NOT_FOUND";
    case 409:
      return "CONFLICT";
    case 429:
    case 503:
      return "SERVICE_UNAVAILABLE";
    case 504:
      return "TIMEOUT";
    default:
      return "INTERNAL_SERVER_ERROR";
  }
}

export async function withOperationErrors<T>(
  operation: () => Promise<T>,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof TRPCError || !(error instanceof AstraRequestError)) {
      throw error;
    }
    throw new TRPCError({
      code: operationErrorCode(error.status),
      message: describeOperationFailure(error.status, error.details),
      cause: error,
    });
  }
}

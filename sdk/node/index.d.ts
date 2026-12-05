// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type JsonObject = { [key: string]: Json };
export type LeasedQueueMessage = {
  messageId: string;
  payload: Json;
  attempt: number;
  leaseToken: string;
  leaseExpiresAt: string;
};
export type CapabilityReference = { capabilityId: string; version: string; manifestDigest: string };
export type CapabilityCatalogItem = {
  capabilityId: string; versionId: string; providerAppId: string; version: string; digest: string;
  state: 'published'; visibility: 'tenant' | 'units' | 'applications' | 'hidden';
  title: string; description: string; publishedAt: string; myAccess: 'none' | 'requested' | 'granted';
  manifest?: JsonObject;
};
export type CapabilityAccessRequestCreate = { capabilityId: string; version: string; purpose: string };
export type CapabilityAccessRequestState = 'pending' | 'withdrawn' | 'declined' | 'accepted';
export type CapabilityAccessRequest = CapabilityAccessRequestCreate & {
  requestId: string; providerAppId: string; consumerAppId: string; manifestDigest: string;
  state: CapabilityAccessRequestState; reason: string | null; grantId: string | null;
  createdAt: string; updatedAt: string;
};
export type ExecutionTarget = { kind: 'capability'; capability: CapabilityReference }
  | { kind: 'composition'; compositionId: string; version: string; compositionDigest: string };
export type Execution = { executionId: string; state: 'accepted' | 'running' | 'auth_required' | 'succeeded' | 'failed' | 'timed_out' | 'outcome_unknown' | 'cancelled'; output?: Json; [key: string]: unknown };
export type ExecutionContext = { purpose: string; dataSubject?: string; dataSubjectKind?: 'login' | 'canonical'; exceptionalAccess?: boolean; emergency?: boolean; justification?: string };
export type RequestOptions = { method?: string; json?: Json; body?: BodyInit; contentType?: string; ifMatch?: string; idempotencyKey?: string; lockId?: string; signal?: AbortSignal; bearer?: string; stream?: boolean };
export type TicketContext = { active: false } | { active: true; context: { tenantId: string; executionId: string; purpose?: string; dataSubject?: string; exceptionalAccess?: boolean; emergency?: boolean; [key: string]: unknown }; [key: string]: unknown };

type UserTokenOptions = { userToken?: string };
type DirectoryPageOptions = UserTokenOptions & { limit?: number; cursor?: string };
export type TokenExchangeResult = { access_token: string; token_type: 'Bearer'; expires_in: number };
export type ApplicationState = 'pending' | 'active' | 'suspended' | 'revoked';
export type Application = {
  appId: string; tenantId: string; displayName: string; oauthClientId: string; providerOrigin: string;
  state: ApplicationState; ownerSubject: string; revision: number; digest: string;
  ownerUnit: string | null; deploymentUnits: string[];
};
export type ApplicationMetadataPatch = Partial<Pick<Application, 'displayName' | 'ownerUnit' | 'deploymentUnits'>>;
export type ApplicationAssignmentInput = {
  unit: string; targetType: 'unit' | 'group' | 'subject'; target: string; role: 'viewer' | 'editor' | 'manager';
};
export type ApplicationAssignment = ApplicationAssignmentInput & {
  assignmentId: string; enabled: boolean; synchronized: boolean;
};
export type ApplicationOidcKeyRotation = { rotationId: string; createdAt: string; appliedAt: string | null };

export type VersionedRecord = { id: string; collection: string; created_at: string; archivedAt?: string; version: number; data: JsonObject };
export type CompatibilityRecord = { id: string; collection: string; created_at: string; archivedAt?: string; data: JsonObject };
export type VersionedRecordResult = { record: VersionedRecord; etag: string | null };
export type CompatibilityRecordResult = { record: CompatibilityRecord; etag: string | null };
export type VersionedRecordPage = { items: VersionedRecord[]; nextCursor: string | null };
export type CompatibilityRecordPage = { items: CompatibilityRecord[]; nextCursor: string | null };
export type CollectionSchemaWrite = {
  schema: JsonObject;
  indexed: string[];
  uniqueKey: string | null;
  searchable: string[];
  sensitive: string[];
  auditActions?: { action: string; sensitivity: 'standard' | 'restricted'; visibleToSubject: boolean }[];
};
export type CollectionSchemaRegistration = CollectionSchemaWrite & { collection: string; auditActions: { action: string; sensitivity: 'standard' | 'restricted'; visibleToSubject: boolean }[] };
export type RecordIncrement = { op: 'increment'; field: string; by: number; min?: number; max?: number };
export type RecordBatchOperation =
  | { op: 'create'; collection: string; data: JsonObject }
  | { op: 'replace'; collection: string; id: string; data: JsonObject; ifMatch: string }
  | { op: 'delete'; collection: string; id: string; ifMatch: string }
  | { op: 'increment'; collection: string; id: string; operations: RecordIncrement[]; ifMatch?: string };
export type RecordBatchResult = { results: { op: 'create' | 'replace' | 'delete' | 'increment'; id: string; version: number | null }[] };
export type RecordLock = { lockId: string; lockedUntil: string };
export type RecordAggregateSource = {
  collection: string; ownerAppId: string; measure: "count" | "sum" | "avg"; field: string | null;
  filters: { field: string; op: "eq" | "in" | "gte" | "lte" | "prefix"; value: unknown }[];
  groupBy: { field: string; day: boolean }[]; createdFrom: string | null; createdTo: string | null;
};
export type RecordAggregate = {
  count: number; value?: number | null;
  groups: { key: (string | number | boolean | null)[]; count: number; value?: number | null }[];
  source: RecordAggregateSource;
};
export type RecordImportResult = { created: number };
export type ExactResourceShareTarget = {
  resourceType: 'record' | 'object';
  resourceId: string;
  granteeAppId: string;
  granteeAppGroup?: never;
  action: 'read';
  expiresAt: string;
};
export type GroupResourceShareTarget = {
  resourceType: 'record';
  resourceId: string;
  granteeAppGroup: string;
  granteeAppId?: never;
  action: 'read';
  expiresAt: string;
};
export type ResourceShareTarget = ExactResourceShareTarget | GroupResourceShareTarget;
export type ExactResourceShareResult = { shareId: string; resourceType: 'record' | 'object'; resourceId: string; granteeAppId: string; action: 'read'; expiresAt: string };
export type GroupResourceShareResult = { shareId: string; resourceType: 'record'; resourceId: string; granteeAppGroup: string; action: 'read'; expiresAt: string };
export type ResourceShareResult = ExactResourceShareResult | GroupResourceShareResult;
export type RecordListFilter = {
  createdFrom?: string;
  createdTo?: string;
  limit?: number;
  order?: 'asc' | 'desc';
  cursor?: string;
  sort?: string;
  where?: Record<string, string>;
  ownerAppId?: string;
};
export type RecordAggregateFilter = {
  groupBy?: string[]; where?: Record<string, string>; ownerAppId?: string;
  createdFrom?: string; createdTo?: string;
} & ({ count?: true; sum?: never; avg?: never } | { sum: string; count?: never; avg?: never } |
     { avg: string; count?: never; sum?: never });
export type VerifiedIdentity = {
  subject: string;
  tenantId: string;
  roles: string[];
  units: string[];
  unitPaths: { id: string; path: string }[];
  groups: string[];
  subjectId?: string;
  preferredUsername?: string;
};
export type RecordRef = { collection: string; id: string };
export type ObjectMetadata = { id: string; size: number; recordRef: RecordRef | null; tags: string[] };
export type ObjectMetadataPage = { items: ObjectMetadata[]; nextCursor: string | null };
export type SearchHit = { type: 'record'; recordRef: RecordRef } | { type: 'object'; objectId: string };
export type SearchPage = { items: SearchHit[]; nextCursor: string | null };
export type ObjectUpload = { file: Blob | Uint8Array | ArrayBuffer | string; recordRef?: RecordRef | null; tags?: string[] };
export type ObjectListFilter = { recordRef?: RecordRef; tag?: string; limit?: number; cursor?: string };
export type CapabilitySubjectAccessEntry = {
  source: 'capability'; accessId: string; executionId: string; accessedAt: string; purpose: string;
  flaggedAt: string | null; state: string; exceptionalAccess?: boolean; emergency: boolean; review: 'pending' | 'justified' | 'unjustified' | null;
  /** Stored reason for the subject's exceptional access, limited to 500 characters. */
  justification?: string;
  consumer: { appId: string; displayName: string | null }; provider: { appId: string; displayName: string | null };
  capability: { capabilityId: string; version: string; title: string | null };
};
export type AppSubjectAccessEntry = {
  source: 'application'; accessId: string; accessedAt: string; purpose: string; flaggedAt: string | null;
  app: { appId: string; displayName: string | null }; action: string; outcome: 'success' | 'denied' | 'failed';
};
export type SubjectAccessPage = {
  entries: (CapabilitySubjectAccessEntry | AppSubjectAccessEntry)[]; nextCursor: string | null;
  truncated: boolean; generatedAt: string;
};

export type DirectoryPage = { items: unknown[]; nextCursor: string | null };
export type DirectoryUnitType = { unitType: string; name: string };
export type DirectoryUnit = { unit: string; unitType: string; name: string };
export type DirectoryGroup = { unit: string; group: string; name: string };
export type DirectoryMember = { unit: string; subject: string; groups: string[] };
export type SubjectConsent = {
  consentId: string;
  capabilityId: string;
  capabilityTitle: string | null;
  purposes: string[];
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  state: 'active' | 'revoked' | 'expired';
} & ({ consumer: { appId: string; displayName: string | null }; recipientUnit?: never } | { recipientUnit: string; consumer?: never });
export type ConsentCreate = { capabilityId: string; purposes: string[]; expiresAt: string } &
  ({ consumerAppId: string; recipientUnit?: never } | { recipientUnit: string; consumerAppId?: never });
export type AuditResourceRef =
  | { type: 'record'; collection: string; id: string }
  | { type: 'object' | 'workflowExecution'; id: string };
export type AuditActor = { kind: 'application' } | { kind: 'user'; subject: string };
export type AppAuditWrite = {
  action: string;
  subjectId?: string;
  resourceRef: AuditResourceRef;
  outcome: 'success' | 'denied' | 'failed';
  purpose: string;
  meta?: Record<string, string | number | boolean | null>;
};
export type AppAuditReceipt = { eventId: string; appId: string; occurredAt: string; actor: AuditActor };
export type AppAuditEntry = Omit<AppAuditReceipt, 'actor'> & Pick<AppAuditWrite, 'action' | 'outcome'> &
  Partial<Pick<AppAuditReceipt, 'actor'> & Pick<AppAuditWrite, 'subjectId' | 'resourceRef' | 'purpose' | 'meta'>> &
  { source: 'application'; unit: string | null; sensitivity: 'standard' | 'restricted' };
export type PlatformAuditEntry = {
  eventId: string; occurredAt: string; tenantId: string; schemaVersion: number; event: string;
  resourceType: string; resourceId: string | null; revision: number | null; actorAppId: string | null;
  issuer: string; subject: string; managementClient: string | null;
  outcome: string; reasonCode: string | null; reason: string | null;
};
export type AuditFilter = { app?: 'self'; action?: string; actor?: string; subjectId?: string; unit?: string; from?: string; to?: string };
export type AuditPage = { items: (PlatformAuditEntry | AppAuditEntry)[]; nextCursor: string | null };
export type WorkflowStart = {
  definitionId: string;
  input?: JsonObject;
  unit?: string;
  taskUnits?: Record<string, string>;
  dueAt?: string;
  taskDueAt?: Record<string, string>;
};
export type WorkflowExecution = {
  id: string;
  definitionId: string;
  status: 'running' | 'completed' | 'cancelled';
  input: JsonObject;
};
export type WorkflowExecutionWithDeadline = WorkflowExecution & { dueAt: string | null };
export type WorkflowTaskClaim = { taskId: string; claimedBy: string; claimedUntil: string };
export type WorkflowTask = {
  taskId: string;
  executionId: string;
  definitionKey: string;
  stepKey: string;
  name: string;
  unit: string;
  candidateGroups: string[];
  dueAt: string | null;
  overdue: boolean;
  claimedBy: string | null;
  claimedUntil: string | null;
};
export type WorkflowPageOptions = { limit?: number; cursor?: string; userToken?: string };
export type WorkflowTaskFilter = WorkflowPageOptions & { definitionKey?: string; unit?: string; candidateGroup?: string; overdue?: boolean };
export type WorkflowTaskCompletion = {
  taskId: string;
  variables?: Record<string, string | number | boolean>;
  output?: JsonObject;
  records?: { collection: string; data: JsonObject }[];
};
export type WorkflowPendingCompletion = { taskId: string; completionStatus: 'pending'; execution: WorkflowExecutionWithDeadline };
export type WorkflowHistoryEntry = {
  taskId: string;
  stepKey: string;
  actorSubject: string;
  unit: string;
  group: string;
  decision: string | null;
  reason: string | null;
  completedAt: string;
};

export function inputDigest(input: Json): string;
export class JuncturaError extends Error { status: number; code: string; requestId?: string; }
export type AppConnectionBundle = Readonly<{
  appId: string; tenantId: string; baseUrl: string; issuer: string; realm: string;
  clientId: string; clientSecret: string; tokenEndpoint: string; discoveryEndpoint: string;
}>;
export function createAppBootstrap(options: {
  url: string; roleId: string; secretId: string; cacheMs?: number; timeoutMs?: number; fetcher?: typeof fetch;
}): (options?: { refresh?: boolean }) => Promise<AppConnectionBundle>;
export function createJuncturaClient(options: { baseUrl: string; issuer?: string; clientId: string; clientSecret: string; timeoutMs?: number; fetcher?: typeof fetch }): Readonly<{
  request(path: string, options?: RequestOptions): Promise<Response>;
  sendMessage(queue: string, payload: Json, options: { idempotencyKey: string; delaySeconds?: number; signal?: AbortSignal }): Promise<{ messageId: string }>;
  leaseMessage(queue: string, options?: { visibilityTimeoutSeconds?: number; signal?: AbortSignal }): Promise<{ message: LeasedQueueMessage | null }>;
  ackMessage(queue: string, id: string, leaseToken: string, options?: { signal?: AbortSignal }): Promise<void>;
  nackMessage(queue: string, id: string, leaseToken: string, options?: { signal?: AbortSignal }): Promise<void>;
  listApplications(options?: UserTokenOptions & { limit?: number; cursor?: string; q?: string; state?: ApplicationState; unit?: string }):
    Promise<{ items: Application[]; nextCursor: string | null }>;
  getApplication(appId: string, options?: UserTokenOptions): Promise<{ application: Application; etag: string | null }>;
  updateApplication(appId: string, metadata: ApplicationMetadataPatch, options?: UserTokenOptions & { ifMatch?: string }):
    Promise<{ application: Application; etag: string | null }>;
  listApplicationAssignments(appId: string, options?: UserTokenOptions): Promise<{ items: ApplicationAssignment[] }>;
  assignApplicationAccess(appId: string, assignment: ApplicationAssignmentInput, options?: UserTokenOptions): Promise<ApplicationAssignment>;
  revokeApplicationAccess(appId: string, assignmentId: string, options?: UserTokenOptions): Promise<void>;
  listApplicationOidcKeys(appId: string, options?: UserTokenOptions): Promise<{ items: ApplicationOidcKeyRotation[] }>;
  rotateApplicationOidcKey(appId: string, options?: UserTokenOptions & { idempotencyKey?: string }): Promise<{ items: ApplicationOidcKeyRotation[] }>;
  identity(options?: { userToken?: string }): Promise<VerifiedIdentity>;
  exchangeToken(subjectToken: string): Promise<TokenExchangeResult>;
  listDirectoryUnitTypes(page?: DirectoryPageOptions): Promise<DirectoryPage>;
  putDirectoryUnitType(unitType: string, name: string, options?: UserTokenOptions): Promise<DirectoryUnitType>;
  deleteDirectoryUnitType(unitType: string, options?: UserTokenOptions): Promise<void>;
  listDirectoryUnits(page?: DirectoryPageOptions): Promise<DirectoryPage>;
  putDirectoryUnit(unit: string, body: { unitType: string; name: string }, options?: UserTokenOptions): Promise<DirectoryUnit>;
  deleteDirectoryUnit(unit: string, options?: UserTokenOptions): Promise<void>;
  listDirectoryGroups(unit: string, page?: DirectoryPageOptions): Promise<DirectoryPage>;
  putDirectoryGroup(unit: string, group: string, name: string, options?: UserTokenOptions): Promise<DirectoryGroup>;
  deleteDirectoryGroup(unit: string, group: string, options?: UserTokenOptions): Promise<void>;
  listDirectoryMembers(unit: string, page?: DirectoryPageOptions): Promise<DirectoryPage>;
  putDirectoryMember(unit: string, subject: string, groups: string[], options?: UserTokenOptions): Promise<DirectoryMember>;
  deleteDirectoryMember(unit: string, subject: string, options?: UserTokenOptions): Promise<void>;
  consent(userToken: string): Readonly<{
    list(): Promise<{ consents: SubjectConsent[] }>;
    create(consent: ConsentCreate, idempotencyKey?: string): Promise<SubjectConsent>;
    revoke(consentId: string): Promise<SubjectConsent>;
  }>;
  subjectAccess(userToken: string): Readonly<{
    list(options?: { limit?: number; cursor?: string }): Promise<SubjectAccessPage>;
    flag(accessId: string, reason: 'unrecognized' | 'other'): Promise<{ accessId: string; flaggedAt: string }>;
    emergencyFeedback(executionId: string, feedback: { decision: 'recognized' | 'unrecognized' | 'other'; message?: string }):
      Promise<{ executionId: string; submittedAt: string }>;
  }>;
  createRecord(collection: string, data: Json, options?: UserTokenOptions): Promise<{ id: string; data: Json; [key: string]: unknown }>;
  getRecord(collection: string, id: string, options?: UserTokenOptions): Promise<{ id: string; data: Json; [key: string]: unknown }>;
  listRecords(collection: string, query?: UserTokenOptions & { limit?: number; order?: 'asc' | 'desc'; cursor?: string }): Promise<{ items: { id: string; collection: string; data: Json; created_at: string }[]; nextCursor: string | null }>;
  registerCollectionSchema(collection: string, schema: CollectionSchemaWrite, options?: UserTokenOptions): Promise<CollectionSchemaRegistration>;
  createVersionedRecord(collection: string, data: JsonObject, options?: UserTokenOptions & { idempotencyKey?: string }): Promise<VersionedRecordResult>;
  getVersionedRecord(collection: string, id: string, options?: UserTokenOptions): Promise<VersionedRecordResult | CompatibilityRecordResult>;
  replaceVersionedRecord(collection: string, id: string, data: JsonObject, options: UserTokenOptions & { ifMatch: string; idempotencyKey?: string }): Promise<VersionedRecordResult | CompatibilityRecordResult>;
  incrementRecord(collection: string, id: string, operations: RecordIncrement[], options?: UserTokenOptions & { ifMatch?: string; idempotencyKey?: string }): Promise<VersionedRecordResult>;
  archiveRecord(collection: string, id: string, options: UserTokenOptions & { ifMatch: string; idempotencyKey?: string }):
    Promise<{ record: { id: string; collection: string; version: number; archivedAt: string }; etag: string | null }>;
  deleteVersionedRecord(collection: string, id: string, ifMatch: string, options?: UserTokenOptions): Promise<void>;
  upsertRecordByKey(collection: string, key: string, data: JsonObject, options?: UserTokenOptions & { ifMatch?: string; idempotencyKey?: string }): Promise<VersionedRecordResult & { created: boolean }>;
  writeRecordBatch(operations: RecordBatchOperation[], options?: UserTokenOptions & { idempotencyKey?: string }): Promise<RecordBatchResult>;
  listFilteredRecords(collection: string, query?: RecordListFilter & UserTokenOptions): Promise<VersionedRecordPage | CompatibilityRecordPage>;
  aggregateRecords(collection: string, query?: RecordAggregateFilter & UserTokenOptions): Promise<RecordAggregate>;
  lockRecord(collection: string, id: string, options?: UserTokenOptions & { ttlSeconds?: number; lockId?: string; idempotencyKey?: string }): Promise<RecordLock>;
  releaseRecordLock(collection: string, id: string, lockId: string, options?: UserTokenOptions): Promise<void>;
  exportAppRecords(query?: UserTokenOptions & { collection?: string }): Promise<Response>;
  importAppRecords(ndjson: string | Uint8Array | ArrayBuffer | ReadableStream<Uint8Array> | Blob, options?: UserTokenOptions & { idempotencyKey?: string }): Promise<RecordImportResult>;
  shareResourceWithAppOrGroup(target: ResourceShareTarget, idempotencyKey?: string, options?: UserTokenOptions): Promise<ResourceShareResult>;
  putObject(id: string, bytes: BodyInit, idempotencyKey?: string, options?: UserTokenOptions): Promise<ObjectMetadata>;
  uploadObject(upload: ObjectUpload, idempotencyKey?: string, options?: UserTokenOptions): Promise<ObjectMetadata>;
  listObjectsByMetadata(filters?: ObjectListFilter & UserTokenOptions): Promise<ObjectMetadataPage>;
  searchReadableResources(query: string, options?: UserTokenOptions & { limit?: number; cursor?: string }): Promise<SearchPage>;
  getObject(id: string, options?: UserTokenOptions): Promise<ArrayBuffer>;
  listExceptionalAccesses(options?: { userToken?: string }): Promise<{ tasks: Array<{
    taskId: string; executionId: string; state: "pending" | "valid" | "invalid";
    actor: string; capabilityId: string; subjectId: string; accessedAt: string;
    justification: string; reviewedAt: string | null; reason: string | null;
  }> }>;
  reviewExceptionalAccess(executionId: string, review: { decision: "valid" | "invalid"; reason: string },
    options?: { userToken?: string }): Promise<{ taskId: string; executionId: string; state: "valid" | "invalid"; reviewedAt: string }>;
  appendAppAuditEvent(body: AppAuditWrite, options?: { idempotencyKey?: string; userToken?: string }): Promise<AppAuditReceipt>;
  queryAppAuditEvents(options?: AuditFilter & { since?: string; until?: string; limit?: number; cursor?: string; userToken?: string }): Promise<AuditPage>;
  exportAppAuditEvents(options?: AuditFilter & { userToken?: string; signal?: AbortSignal }): Promise<Response>;
  streamAuthorizedEvents(options?: { userToken?: string; signal?: AbortSignal }): Promise<Response>;
  workflowDefinitions(): Promise<unknown>;
  startWorkflow(definitionId: string, input: Json, idempotencyKey?: string): Promise<unknown>;
  startWorkflowWithDeadlines(body: WorkflowStart, options?: { idempotencyKey?: string; userToken?: string }): Promise<WorkflowExecution & { dueAt?: string | null }>;
  getWorkflowWithDeadline(executionId: string, options?: { userToken?: string }): Promise<WorkflowExecutionWithDeadline>;
  listWorkflowTasks(filters?: WorkflowTaskFilter): Promise<{ items: WorkflowTask[]; nextCursor: string | null }>;
  claimWorkflowTask(taskId: string, options?: { ttlSeconds?: number; userToken?: string }): Promise<WorkflowTaskClaim>;
  releaseWorkflowTask(taskId: string, options?: { userToken?: string }): Promise<void>;
  completeWorkflowTask(executionId: string, body: WorkflowTaskCompletion, options: { idempotencyKey: string; userToken?: string }): Promise<WorkflowPendingCompletion>;
  cancelWorkflowWithPendingCheck(executionId: string, options?: { userToken?: string }): Promise<void>;
  listWorkflowTaskHistory(executionId: string, page?: WorkflowPageOptions): Promise<{ items: WorkflowHistoryEntry[]; nextCursor: string | null }>;
  discover(query?: { limit?: number; cursor?: string }): Promise<unknown>;
  listCapabilityCatalog(options?: { limit?: number; cursor?: string; userToken?: string }):
    Promise<{ items: CapabilityCatalogItem[]; nextCursor: string | null }>;
  createCapabilityAccessRequest(body: CapabilityAccessRequestCreate, idempotencyKey?: string): Promise<CapabilityAccessRequest>;
  listCapabilityAccessRequests(options?: {
    direction?: 'incoming' | 'outgoing'; state?: CapabilityAccessRequestState; limit?: number; cursor?: string; userToken?: string;
  }): Promise<{ items: CapabilityAccessRequest[]; nextCursor: string | null }>;
  getCapabilityAccessRequest(requestId: string, options?: { userToken?: string }): Promise<CapabilityAccessRequest>;
  withdrawCapabilityAccessRequest(requestId: string): Promise<CapabilityAccessRequest>;
  declineCapabilityAccessRequest(requestId: string, reason: string, options?: { userToken?: string }): Promise<CapabilityAccessRequest>;
  acceptCapabilityAccessRequest(requestId: string, options?: { userToken?: string }): Promise<CapabilityAccessRequest>;
  execute(target: ExecutionTarget, input: Json, idempotencyKey?: string, context?: ExecutionContext, options?: { userToken?: string }): Promise<Execution>;
  redeemTicket(invocation: { authorization: string | undefined; invocationId: string; input: Json }): Promise<TicketContext>;
  execution(id: string, options?: { userToken?: string }): Promise<Execution>;
  waitForExecution(id: string, options?: { timeoutMs?: number; intervalMs?: number; signal?: AbortSignal; userToken?: string }): Promise<Execution>;
}>;

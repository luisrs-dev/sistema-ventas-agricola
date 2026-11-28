CREATE TABLE production_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  workerId BIGINT UNSIGNED NOT NULL,
  productId BIGINT UNSIGNED NOT NULL,
  createdBy BIGINT UNSIGNED NOT NULL,
  productionDate DATE NOT NULL,
  unitCode VARCHAR(16) NOT NULL,
  quantity DECIMAL(12,3) NOT NULL,
  appliedRate DECIMAL(12,2) NOT NULL,
  generatedAmount DECIMAL(20,0) NOT NULL,
  recordedAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updatedAt DATETIME(3) NOT NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  notes VARCHAR(500) NULL,
  voidedAt DATETIME(3) NULL,
  INDEX production_records_workerId_productionDate_id_idx (workerId, productionDate, id),
  INDEX production_records_productId_productionDate_id_idx (productId, productionDate, id),
  INDEX production_records_productionDate_id_idx (productionDate, id),
  CONSTRAINT production_records_quantity_check CHECK (quantity > 0),
  CONSTRAINT production_records_rate_check CHECK (appliedRate > 0),
  CONSTRAINT production_records_amount_check CHECK (generatedAmount = ROUND(quantity * appliedRate, 0)),
  CONSTRAINT production_records_workerId_fkey FOREIGN KEY (workerId) REFERENCES workers(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT production_records_productId_fkey FOREIGN KEY (productId) REFERENCES products(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT production_records_createdBy_fkey FOREIGN KEY (createdBy) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE audit_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  actorId BIGINT UNSIGNED NOT NULL,
  occurredAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  action VARCHAR(40) NOT NULL,
  entityType VARCHAR(40) NOT NULL,
  entityId BIGINT UNSIGNED NOT NULL,
  `before` JSON NULL,
  `after` JSON NULL,
  INDEX audit_events_entityType_entityId_occurredAt_idx (entityType, entityId, occurredAt),
  CONSTRAINT audit_events_actorId_fkey FOREIGN KEY (actorId) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE idempotency_requests (
  actorId BIGINT UNSIGNED NOT NULL,
  operation VARCHAR(40) NOT NULL,
  requestKey VARCHAR(80) COLLATE utf8mb4_bin NOT NULL,
  payloadHash BINARY(32) NOT NULL,
  result JSON NOT NULL,
  createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (actorId, operation, requestKey),
  CONSTRAINT idempotency_requests_actorId_fkey FOREIGN KEY (actorId) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

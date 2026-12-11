CREATE TABLE payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  folio VARCHAR(40) NOT NULL,
  workerId BIGINT UNSIGNED NOT NULL,
  createdBy BIGINT UNSIGNED NOT NULL,
  paidOn DATE NOT NULL,
  calculatedTotal DECIMAL(20,0) NOT NULL,
  amountPaid DECIMAL(20,0) NOT NULL,
  method ENUM('CASH','TRANSFER','OTHER') NOT NULL,
  receiptSnapshot JSON NOT NULL,
  createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX payments_folio_key (folio),
  INDEX payments_workerId_paidOn_id_idx (workerId, paidOn, id),
  CONSTRAINT payments_workerId_fkey FOREIGN KEY (workerId) REFERENCES workers(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT payments_createdBy_fkey FOREIGN KEY (createdBy) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT payments_amount_check CHECK (amountPaid = calculatedTotal AND amountPaid >= 0)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE payment_items (
  paymentId BIGINT UNSIGNED NOT NULL,
  productionId BIGINT UNSIGNED NOT NULL,
  productionDate DATE NOT NULL,
  productName VARCHAR(120) NOT NULL,
  unitCode VARCHAR(16) NOT NULL,
  quantity DECIMAL(12,3) NOT NULL,
  appliedRate DECIMAL(12,2) NOT NULL,
  generatedAmount DECIMAL(20,0) NOT NULL,
  PRIMARY KEY (paymentId, productionId),
  UNIQUE INDEX payment_items_productionId_key (productionId),
  CONSTRAINT payment_items_paymentId_fkey FOREIGN KEY (paymentId) REFERENCES payments(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT payment_items_productionId_fkey FOREIGN KEY (productionId) REFERENCES production_records(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

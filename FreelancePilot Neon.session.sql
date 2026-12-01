CREATE TYPE "UserRole" AS ENUM (
    'CLIENT',
    'FREELANCER',
    'BOTH',
    'ADMIN'
);

CREATE TYPE "ProjectStatus" AS ENUM (
    'OPEN',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED'
);

CREATE TYPE "ProposalStatus" AS ENUM (
    'DRAFT',
    'SENT',
    'ACCEPTED',
    'REJECTED',
    'EXPIRED',
    'WITHDRAWN'
);

CREATE TYPE "InvoiceStatus" AS ENUM (
    'DRAFT',
    'SENT',
    'PARTIALLY_PAID',
    'PAID',
    'OVERDUE',
    'CANCELLED'
);

CREATE TYPE "PaymentStatus" AS ENUM (
    'PENDING',
    'COMPLETED',
    'FAILED',
    'REFUNDED'
);

CREATE TYPE "TaskStatus" AS ENUM (
    'TODO',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED'
);

CREATE TYPE "TaskPriority" AS ENUM (
    'LOW',
    'MEDIUM',
    'HIGH',
    'URGENT'
);

CREATE TYPE "NotificationType" AS ENUM (
    'GENERAL',
    'PROJECT',
    'PROPOSAL',
    'INVOICE',
    'PAYMENT',
    'TASK'
);


-- =====================================================
-- 5. USER TABLE
-- =====================================================

CREATE TABLE "User" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    "name" VARCHAR(150) NOT NULL,
    "email" VARCHAR(255) NOT NULL UNIQUE,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'FREELANCER',

    "phone" VARCHAR(30),
    "avatarUrl" TEXT,
    "bio" TEXT,

    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "User_role_idx"
ON "User"("role");


-- =====================================================
-- 6. CLIENT TABLE
-- =====================================================

CREATE TABLE "Client" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    "userId" UUID NOT NULL,

    "name" VARCHAR(150) NOT NULL,
    "email" VARCHAR(255),
    "phone" VARCHAR(30),

    "company" VARCHAR(150),
    "address" TEXT,
    "notes" TEXT,

    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Client_userId_fkey"
        FOREIGN KEY ("userId")
        REFERENCES "User"("id")
        ON DELETE CASCADE
);

CREATE INDEX "Client_userId_idx"
ON "Client"("userId");

CREATE INDEX "Client_email_idx"
ON "Client"("email");


-- =====================================================
-- 7. PROJECT TABLE
-- =====================================================

CREATE TABLE "Project" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    "userId" UUID NOT NULL,
    "clientId" UUID,

    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,

    "status" "ProjectStatus" NOT NULL DEFAULT 'OPEN',

    "budget" DECIMAL(12,2),
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',

    "startDate" DATE,
    "dueDate" DATE,
    "completedAt" TIMESTAMP(3),

    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Project_userId_fkey"
        FOREIGN KEY ("userId")
        REFERENCES "User"("id")
        ON DELETE CASCADE,

    CONSTRAINT "Project_clientId_fkey"
        FOREIGN KEY ("clientId")
        REFERENCES "Client"("id")
        ON DELETE SET NULL,

    CONSTRAINT "Project_budget_check"
        CHECK ("budget" IS NULL OR "budget" >= 0),

    CONSTRAINT "Project_dates_check"
        CHECK (
            "dueDate" IS NULL
            OR "startDate" IS NULL
            OR "dueDate" >= "startDate"
        )
);

CREATE INDEX "Project_userId_idx"
ON "Project"("userId");

CREATE INDEX "Project_clientId_idx"
ON "Project"("clientId");

CREATE INDEX "Project_status_idx"
ON "Project"("status");

CREATE INDEX "Project_dueDate_idx"
ON "Project"("dueDate");


-- =====================================================
-- 8. PROPOSAL TABLE
-- =====================================================

CREATE TABLE "Proposal" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    "userId" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "projectId" UUID,

    "title" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,

    "amount" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',

    "status" "ProposalStatus" NOT NULL DEFAULT 'DRAFT',

    "validUntil" DATE,
    "sentAt" TIMESTAMP(3),
    "respondedAt" TIMESTAMP(3),

    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Proposal_userId_fkey"
        FOREIGN KEY ("userId")
        REFERENCES "User"("id")
        ON DELETE CASCADE,

    CONSTRAINT "Proposal_clientId_fkey"
        FOREIGN KEY ("clientId")
        REFERENCES "Client"("id")
        ON DELETE CASCADE,

    CONSTRAINT "Proposal_projectId_fkey"
        FOREIGN KEY ("projectId")
        REFERENCES "Project"("id")
        ON DELETE SET NULL,

    CONSTRAINT "Proposal_amount_check"
        CHECK ("amount" >= 0)
);

CREATE INDEX "Proposal_userId_idx"
ON "Proposal"("userId");

CREATE INDEX "Proposal_clientId_idx"
ON "Proposal"("clientId");

CREATE INDEX "Proposal_projectId_idx"
ON "Proposal"("projectId");

CREATE INDEX "Proposal_status_idx"
ON "Proposal"("status");


-- =====================================================
-- 9. INVOICE TABLE
-- =====================================================

CREATE TABLE "Invoice" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    "userId" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "projectId" UUID,

    "invoiceNumber" VARCHAR(50) NOT NULL,

    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,

    "subtotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,

    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',

    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',

    "issueDate" DATE NOT NULL DEFAULT CURRENT_DATE,
    "dueDate" DATE,
    "paidAt" TIMESTAMP(3),

    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Invoice_userId_fkey"
        FOREIGN KEY ("userId")
        REFERENCES "User"("id")
        ON DELETE CASCADE,

    CONSTRAINT "Invoice_clientId_fkey"
        FOREIGN KEY ("clientId")
        REFERENCES "Client"("id")
        ON DELETE CASCADE,

    CONSTRAINT "Invoice_projectId_fkey"
        FOREIGN KEY ("projectId")
        REFERENCES "Project"("id")
        ON DELETE SET NULL,

    CONSTRAINT "Invoice_number_unique"
        UNIQUE ("userId", "invoiceNumber"),

    CONSTRAINT "Invoice_amount_check"
        CHECK (
            "subtotal" >= 0
            AND "taxAmount" >= 0
            AND "totalAmount" >= 0
        )
);

CREATE INDEX "Invoice_userId_idx"
ON "Invoice"("userId");

CREATE INDEX "Invoice_clientId_idx"
ON "Invoice"("clientId");

CREATE INDEX "Invoice_projectId_idx"
ON "Invoice"("projectId");

CREATE INDEX "Invoice_status_idx"
ON "Invoice"("status");

CREATE INDEX "Invoice_dueDate_idx"
ON "Invoice"("dueDate");


-- =====================================================
-- 10. PAYMENT TABLE
-- =====================================================

CREATE TABLE "Payment" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    "invoiceId" UUID NOT NULL,

    "amount" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',

    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',

    "paymentMethod" VARCHAR(50),
    "transactionReference" VARCHAR(255),

    "paidAt" TIMESTAMP(3),

    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_invoiceId_fkey"
        FOREIGN KEY ("invoiceId")
        REFERENCES "Invoice"("id")
        ON DELETE CASCADE,

    CONSTRAINT "Payment_amount_check"
        CHECK ("amount" > 0)
);

CREATE INDEX "Payment_invoiceId_idx"
ON "Payment"("invoiceId");

CREATE INDEX "Payment_status_idx"
ON "Payment"("status");

CREATE INDEX "Payment_transactionReference_idx"
ON "Payment"("transactionReference");


-- =====================================================
-- 11. TASK TABLE
-- =====================================================

CREATE TABLE "Task" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    "userId" UUID NOT NULL,
    "projectId" UUID NOT NULL,

    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,

    "status" "TaskStatus" NOT NULL DEFAULT 'TODO',
    "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM',

    "dueDate" DATE,
    "completedAt" TIMESTAMP(3),

    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Task_userId_fkey"
        FOREIGN KEY ("userId")
        REFERENCES "User"("id")
        ON DELETE CASCADE,

    CONSTRAINT "Task_projectId_fkey"
        FOREIGN KEY ("projectId")
        REFERENCES "Project"("id")
        ON DELETE CASCADE
);

CREATE INDEX "Task_userId_idx"
ON "Task"("userId");

CREATE INDEX "Task_projectId_idx"
ON "Task"("projectId");

CREATE INDEX "Task_status_idx"
ON "Task"("status");

CREATE INDEX "Task_priority_idx"
ON "Task"("priority");

CREATE INDEX "Task_dueDate_idx"
ON "Task"("dueDate");


-- =====================================================
-- 12. NOTIFICATION TABLE
-- =====================================================

CREATE TABLE "Notification" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    "userId" UUID NOT NULL,

    "title" VARCHAR(200) NOT NULL,
    "message" TEXT NOT NULL,

    "type" "NotificationType" NOT NULL DEFAULT 'GENERAL',

    "isRead" BOOLEAN NOT NULL DEFAULT FALSE,
    "readAt" TIMESTAMP(3),

    "link" TEXT,

    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_userId_fkey"
        FOREIGN KEY ("userId")
        REFERENCES "User"("id")
        ON DELETE CASCADE
);

CREATE INDEX "Notification_userId_idx"
ON "Notification"("userId");

CREATE INDEX "Notification_isRead_idx"
ON "Notification"("isRead");

CREATE INDEX "Notification_createdAt_idx"
ON "Notification"("createdAt");


-- =====================================================
-- 13. AUTOMATIC UPDATED AT FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW."updatedAt" = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;


-- =====================================================
-- 14. CREATE UPDATED AT TRIGGERS
-- =====================================================

CREATE TRIGGER "User_updatedAt_trigger"
BEFORE UPDATE ON "User"
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER "Client_updatedAt_trigger"
BEFORE UPDATE ON "Client"
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER "Project_updatedAt_trigger"
BEFORE UPDATE ON "Project"
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER "Proposal_updatedAt_trigger"
BEFORE UPDATE ON "Proposal"
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER "Invoice_updatedAt_trigger"
BEFORE UPDATE ON "Invoice"
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER "Payment_updatedAt_trigger"
BEFORE UPDATE ON "Payment"
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER "Task_updatedAt_trigger"
BEFORE UPDATE ON "Task"
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER "Notification_updatedAt_trigger"
BEFORE UPDATE ON "Notification"
FOR EACH ROW EXECUTE FUNCTION update_updated_at();


-- =====================================================
-- 15. COMPLETE DATABASE SETUP
-- =====================================================

COMMIT;
#!/bin/sh

set -e

# Colors
RED='\033[0;31m'
REDBOLD='\033[1;31m'
YELLOW='\033[0;33m'
GREEN='\033[0;32m'
NC='\033[0m' # No Color
tool="docker"

PWD="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE="$PWD/.env"

echo "The pwd is $PWD"

# Check if docker exists in the system PATH
if ! command -v "$tool" >/dev/null 2>&1; then
    echo "${RED}Error: '$tool' is not installed or not in PATH.${NC}" >&2
    exit 1
fi

# Check if image postgres:latest is in the system
if ! $tool image inspect postgres:latest >/dev/null 2>&1; then
    echo "${YELLOW}Note: 'postgres:latest' image not found locally. Pulling...${NC}"

    # Try to pull the image
    if $tool pull docker.io/library/postgres:latest; then
        echo "${GREEN}Successfully pulled 'postgres:latest'.${NC}"
    else
        echo "${RED}Failed to pull 'postgres:latest'.${NC}" >&2
        exit 1
    fi
else
    echo "${GREEN}'postgres:latest' image is available.${NC}"
fi

# Get from `env` file
if [ -f "$ENV_FILE" ]; then
    echo "${GREEN}Loading environment from $ENV_FILE${NC}"
    set -o allexport
    . "$ENV_FILE"
    set +o allexport
else
    echo "${RED}Error: $ENV_FILE file not found.${NC}" >&2
    exit 1
fi

# Check required environment variables
missing_vars=0

# Check DB_NAME
if [ -z "$DB_NAME" ]; then
    echo "${RED}Error: Required environment variable 'DB_NAME' is not set in $ENV_FILE${NC}" >&2
    missing_vars=1
else
    echo "${GREEN}✓ DB_NAME is set${NC}"
fi

# Check DB_USER
if [ -z "$DB_USER" ]; then
    echo "${RED}Error: Required environment variable 'DB_USER' is not set in $ENV_FILE${NC}" >&2
    missing_vars=1
else
    echo "${GREEN}✓ DB_USER is set${NC}"
fi

# Check DB_PASS
if [ -z "$DB_PASS" ]; then
    echo "${RED}Error: Required environment variable 'DB_PASS' is not set in $ENV_FILE${NC}" >&2
    missing_vars=1
else
    echo "${GREEN}✓ DB_PASS is set${NC}"
fi

# Check DB_PORT
if [ -z "$DB_PORT" ]; then
    echo "${RED}Error: Required environment variable 'DB_PORT' is not set in $ENV_FILE${NC}" >&2
    missing_vars=1
else
    echo "${GREEN}✓ DB_PORT is set${NC}"
fi

# Check DB_HOST
if [ -z "$DB_HOST" ]; then
    echo "${RED}Error: Required environment variable 'DB_HOST' is not set in $ENV_FILE${NC}" >&2
    missing_vars=1
else
    echo "${GREEN}✓ DB_HOST is set${NC}"
fi

# Check CONTAINER_NAME
if [ -z "$CONTAINER_NAME" ]; then
    echo "${RED}Error: Required environment variable 'CONTAINER_NAME' is not set in $ENV_FILE${NC}" >&2
    missing_vars=1
else
    echo "${GREEN}✓ CONTAINER_NAME is set${NC}"
fi

# Check DROPBOX_APP_KEY
if [ -z "$DROPBOX_APP_KEY" ]; then
    echo "${RED}Error: Required environment variable 'DROPBOX_APP_KEY' is not set in $ENV_FILE${NC}" >&2
    missing_vars=1
else
    echo "${GREEN}✓ DROPBOX_APP_KEY is set${NC}"
fi

# Check DROPBOX_APP_SECRET
if [ -z "$DROPBOX_APP_SECRET" ]; then
    echo "${RED}Error: Required environment variable 'DROPBOX_APP_SECRET' is not set in $ENV_FILE${NC}" >&2
    missing_vars=1
else
    echo "${GREEN}✓ DROPBOX_APP_SECRET is set${NC}"
fi

# Check DROPBOX_REFRESH_TOKEN
if [ -z "$DROPBOX_REFRESH_TOKEN" ]; then
    echo "${RED}Error: Required environment variable 'DROPBOX_REFRESH_TOKEN' is not set in $ENV_FILE${NC}" >&2
    missing_vars=1
else
    echo "${GREEN}✓ DROPBOX_REFRESH_TOKEN is set${NC}"
fi

# Check DATABASE_URL
if [ -z "$DATABASE_URL" ]; then
    echo "${RED}Error: Required environment variable 'DATABASE_URL' is not set in $ENV_FILE${NC}" >&2
    missing_vars=1
else
    echo "${GREEN}✓ DATABASE_URL is set${NC}"
fi

# Check DATABASE_URL
if [ -z "$PORT" ]; then
    echo "${RED}Error: Required environment variable 'PORT' is not set in $ENV_FILE${NC}" >&2
    missing_vars=1
else
    echo "${GREEN}✓ PORT is set${NC}"
fi

# Check DATABASE_URL
if [ -z "$NODE_ENV" ]; then
    echo "${RED}Error: Required environment variable 'NODE_ENV' is not set in $ENV_FILE${NC}" >&2
    missing_vars=1
else
    echo "${GREEN}✓ NODE_ENV is set${NC}"
fi

if [ $missing_vars -eq 1 ]; then
    echo "${REDBOLD}Please set all required environment variables in $ENV_FILE${NC}" >&2
    exit 1
fi

echo "${GREEN}All required environment variables are set.${NC}"

# Check if container exists
if $tool container inspect "$CONTAINER_NAME" >/dev/null 2>&1; then
    echo "${YELLOW}Container ${CONTAINER_NAME} found. Stopping and removing it with its volumes...\nOnly anonymous volumes will be removes, if you are using named ones, removed them explicitly.${NC}"

    # Stop the container if it's running
    if $tool container inspect -f '{{.State.Running}}' "$CONTAINER_NAME" | grep -q true; then
        echo "${YELLOW}Stopping running container...${NC}"
        if ! $tool stop "$CONTAINER_NAME"; then
            echo "${RED}Failed to stop the container.${NC}" >&2
            exit 1
        fi
    fi

    # Get associated anonymous volumes
    VOLUMES=$($tool inspect --format '{{ range .Mounts }}{{ if eq .Type "volume" }}{{ .Name }} {{ end }}{{ end }}' "$CONTAINER_NAME")

    # Remove the container
    if $tool rm "$CONTAINER_NAME"; then
        echo "${GREEN}Successfully removed container ${CONTAINER_NAME}.${NC}"
    else
        echo "${RED}Failed to remove container ${CONTAINER_NAME}.${NC}" >&2
        exit 1
    fi

    # Remove associated volumes
    for VOLUME in $VOLUMES; do
        echo "${YELLOW}Removing volume $VOLUME...${NC}"
        if $tool volume rm "$VOLUME"; then
            echo "${GREEN}Removed volume $VOLUME.${NC}"
        else
            echo "${RED}Failed to remove volume $VOLUME.${NC}" >&2
        fi
    done

else
    echo "${GREEN}Container '${CONTAINER_NAME}' not found. Nothing to clean up.${NC}"
fi

# Check if port is available
if lsof -i :"$DB_PORT" >/dev/null 2>&1; then
    echo "${RED}Error: Port $DB_PORT is already in use.${NC}" >&2
    exit 1
else
    echo "Port $DB_PORT will be used."
fi

echo "$CONTAINER_NAME will be created with details from the $ENV_FILE file."

# Try creating a container
if $tool run --name $CONTAINER_NAME \
    -e POSTGRES_USER="$DB_USER" \
    -e POSTGRES_PASSWORD="$DB_PASS" \
    -e POSTGRES_DB="$DB_NAME" \
    -p "$DB_PORT:5432" \
    -d postgres:latest; then
    echo "${GREEN}Successfully created the container.${NC}"
else
    echo "${RED}Failed to create container.${NC}" >&2
    exit 1
fi

# Wait for PostgreSQL to be ready
echo "${YELLOW}Waiting for PostgreSQL to be ready...${NC}"
sleep 5

# Check if the container is running or not
if $tool container inspect -f '{{.State.Running}}' "$CONTAINER_NAME" 2>/dev/null | grep -q true; then
    echo "${GREEN}Container $CONTAINER_NAME is running.${NC}"
else
    echo "${RED}Container $CONTAINER_NAME is not running.${NC}" >&2
    exit 1
fi

# Check if container is running and healthy
if $tool ps -q -f name=$CONTAINER_NAME | grep -q .; then
    echo "${GREEN}PostgreSQL container is running successfully!${NC}"
    echo "${GREEN}Connection details:${NC}"
    echo "Host: $DB_HOST"
    echo "Port: $DB_PORT"
    echo "Database: $DB_NAME"
    echo "User: $DB_USER"
else
    echo "${RED}Failed to start PostgreSQL container.${NC}" >&2
    exit 1
fi

# Check if node exists in the system PATH
if ! command -v "node" >/dev/null 2>&1; then
    echo "${RED}Error: Node.js is not installed or not in PATH.${NC}" >&2
    exit 1
else
    nodeVer=$(node -v)
    echo "Using Node.js ${nodeVer}"
fi

# Check if node exists in the system PATH
if ! command -v "npm" >/dev/null 2>&1; then
    echo "${RED}Error: Node Package Manager is not installed or not in PATH.${NC}" >&2
    exit 1
else
    npmVer=$(npm -v)
    echo "Using NPM v${npmVer}"
fi
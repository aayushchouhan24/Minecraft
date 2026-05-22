# 🌌 SheryCraft Enterprise Architecture Blueprint

> **Document Status:** FINAL / APPROVED FOR DEVELOPMENT
> **Classification:** INTERNAL / CTO CONFIDENTIAL
> **Subject:** Complete Minecraft Ecosystem Platform Architecture

---

## 1. Executive Summary

This document serves as the **1000% comprehensive CTO blueprint** for the SheryCraft Ecosystem. This is not a mere Minecraft launcher or simple server hosting panel. It is a **fully integrated, horizontally scalable, modular platform** that completely orchestrates the Minecraft experience from player registration on the website, to downloading modpacks via a custom cross-platform Tauri launcher, injecting secure JWT tokens, and deploying isolated Docker-based Arclight/NeoForge instances dynamically on AWS.

Prism Launcher Core manages the complex runtime binaries, freeing our platform to handle orchestration, authentication, distribution, and monetization.

---

## 2. Core Ecosystem Architecture

```mermaid
graph TD
    %% Core Users
    Player[Player]
    Admin[Admin]

    %% Frontend Layer
    Web[Next.js Website / Dashboard]
    Launcher[Tauri + React + Prism Launcher]
    Panel[React Admin Orchestration Panel]

    %% Backend Layer (Node.js)
    subgraph "SheryCraft Core Backend"
        AuthAPI[Auth API & JWT Issuer]
        PackAPI[Modpack Distribution API]
        Orchestrator[Server Orchestrator API]
        Realtime[Socket.IO Real-time Engine]
    end

    %% Data Layer
    MongoDB[(MongoDB Atlas)]
    Redis[(Redis Cache / Sessions)]
    Pixxo[Pixxo SDK]
    S3[(AWS S3 / R2)]

    %% Infrastructure Layer
    subgraph "AWS Elastic Infrastructure"
        EC2[AWS EC2 Instances c7a/c7i]
        Docker1[Docker: Arclight Server 1]
        Docker2[Docker: Arclight Server N]
    end

    %% Relationships
    Player -->|Logins| Web
    Player -->|Plays| Launcher
    Admin -->|Manages| Panel

    Web & Launcher & Panel --> AuthAPI
    Launcher --> PackAPI
    Panel --> Orchestrator

    AuthAPI & PackAPI & Orchestrator --> MongoDB
    AuthAPI & Orchestrator & Realtime <--> Redis
    PackAPI --> Pixxo
    Orchestrator --> S3

    Orchestrator -->|AWS SDK| EC2
    EC2 -->|Creates| Docker1
    EC2 -->|Creates| Docker2
    Launcher -->|JWT Injected Connection| Docker1
```

---

## 3. Technology Stack

### 💻 Frontend & Admin Orchestration
- **Framework:** React / Next.js
- **Styling:** TailwindCSS
- **Animations:** Framer Motion
- **Data Fetching:** React Query
- **State Management:** Zustand

### ⚙️ Backend Services
- **Runtime:** Node.js + Express.js
- **Database:** MongoDB Atlas
- **In-Memory Store:** Redis
- **Realtime:** Socket.IO

### 🚀 Desktop Launcher
- **GUI Framework:** Tauri (React + Tailwind + Zustand)
- **Backend Bridge:** Rust
- **Minecraft Core:** Prism Launcher Fork (Handles Java, NeoForge installs, and instance runtimes)
- **Outputs:** Windows (`.exe`, `.msi`), macOS (`.dmg`, `.app`), Linux (`.AppImage`, `.deb`, `.rpm`)

### 🎮 Minecraft Runtime
- **Server Software:** Arclight (Spigot + Forge hybrid)
- **Mod Loader:** NeoForge
- **Version:** 1.21.x
- **Java:** JDK 21

### ☁️ Infrastructure & DevOps
- **Cloud Provider:** AWS (EC2, VPC, IAM)
- **Containerization:** Docker (Isolated networking/RAM/CPU per instance)
- **Edge & DNS:** Cloudflare
- **CI/CD:** GitHub Actions
- **Storage:** Pixxo SDK Node + AWS S3 / Cloudflare R2

---

## 4. Intelligent Storage Routing

We implement strict storage segregation to optimize bandwidth costs and delivery speed.

### Pixxo SDK (Asset Delivery)
Used exclusively for small, highly-requested graphical assets.
```text
/packs/banners
/news/images
/users/avatars
/shaders/previews
/resourcepacks/previews
```

### AWS S3 / Cloudflare R2 (Heavy Objects)
Used for massive binary blobs and cold storage.
```text
/modpacks/zip-bundles
/libraries/minecraft-jars
/backups/world-archives
```

---

## 5. Security & Authentication Flow

By explicitly setting `online-mode=false` and `enforce-secure-profile=false`, we rip out Mojang's authentication and replace it with our own cryptographically secure JWT implementation. This prevents session hijacking, username spoofing, and unauthorized joins.

### JWT Structure Payload

```json
{
  "iss": "SheryCraft-Auth-System",
  "sub": "user_id_123456",
  "username": "EpicPlayer99",
  "sessionId": "sess_8f92a1b",
  "launcherVersion": "v1.4.2",
  "packVersion": "v2.0.1",
  "permissions": ["player", "vip"],
  "exp": 1716422400
}
```

### Authentication Lifecycle

```mermaid
sequenceDiagram
    participant Player
    participant Launcher
    participant API
    participant Server Plugin

    Player->>Launcher: Enters Credentials
    Launcher->>API: POST /api/auth/login
    API-->>Launcher: Returns JWT Token
    Launcher->>API: GET /api/packs/sync
    API-->>Launcher: Returns Manifest
    Launcher->>Launcher: Prism Core: Sync Mods/Config
    Launcher->>Launcher: Launch JVM with JWT injected as Arg
    Launcher->>Server Plugin: Connects to Arclight (IP:Port)
    Server Plugin->>Server Plugin: Intercept Login Event
    Server Plugin->>Server Plugin: Validate JWT Signature (RSA)
    alt Invalid JWT
        Server Plugin-->>Launcher: Disconnect (Invalid Session)
    else Valid JWT
        Server Plugin-->>Launcher: Allow Join
    end
```

---

## 6. Game Server Base Ecosystem

Every single server strictly adheres to this foundation. **No Paper. No Fabric. No Mohist.**

### Base Specifications
- **Runtime:** Arclight 1.21.x + NeoForge + Java 21
- **OS Base:** Ubuntu 24.04 inside an isolated Docker container

### Base Performance Mods (Mandatory on every server)
```text
ModernFix, FerriteCore, Connectivity, PacketFixer, MemoryLeakFix, Spark, 
AIImprovements, AlternateCurrent, FastSuite, FastWorkbench, Clumps, 
Noisium, ServerCore, SmoothChunkSave, GetItTogetherDrops
```

### Base Security Plugins
```text
NoChatReports, EasyAuth, CustomAuthPlugin (Validates platform JWTs)
```

### Base Client Mods (Injected into every pack)
```text
Embeddium, ImmediatelyFast, ModernFix, FerriteCore, EntityCulling, 
MoreCulling, NoChatReports
```

---

## 7. Dynamic AWS Deployment & Tiering

The Orchestrator API listens to the Admin Panel and dynamically triggers Docker deployments across AWS EC2 instances based on exact sizing requirements.

| Tier | Player Target | AWS Instance | Compute Specs |
|------|---------------|--------------|---------------|
| **Mini** | 2-5 Players | `t3.large` | 2 vCPU, 8GB RAM |
| **Small** | 5-10 Players | `c7a.xlarge` | 4 vCPU, 8GB RAM |
| **Medium** | 10-20 Players | `c7a.2xlarge`| 8 vCPU, 16GB RAM |
| **Large** | 20-40 Players | `c7a.4xlarge`| 16 vCPU, 32GB RAM |
| **Extreme** | 40-80 Players | `c7a.8xlarge`| 32 vCPU, 64GB RAM |
| **Ultra** | 80-150 Players | `c7i.8xlarge`| 32 vCPU, 64GB RAM (Intel Gen4) |
| **Titan** | 150-300 Players| `c7i.12xlarge`| 48 vCPU, 96GB RAM |
| **Enterprise**| 300+ Players | `c7i.16xlarge+`| 64+ vCPU, 128GB+ RAM |

### Auto-Generated JVM Flags Algorithm

The API dynamically calculates flags based on the selected tier. Hardcoding is forbidden.
```javascript
function generateJVMFlags(tierRamGb, playerCount) {
  const heap = `${tierRamGb}G`;
  const g1NewSize = playerCount > 50 ? "40" : "30";
  return [
    `-Xms${heap}`, `-Xmx${heap}`,
    `-XX:+UseG1GC`,
    `-XX:G1NewSizePercent=${g1NewSize}`,
    `-XX:G1MaxNewSizePercent=50`,
    `-XX:G1HeapRegionSize=16M`,
    `-XX:G1ReservePercent=20`,
    `-XX:InitiatingHeapOccupancyPercent=15`,
    `-Dusing.aikars.flags=https://mcflags.emc.gs`,
    `-Daikars.new.flags=true`
  ];
}
```

---

## 8. Server Orchestration Lifecycle

### Folder Structure (Per Docker Volume)
```text
/server_data_{id}
 ├── /core           # Arclight/NeoForge binaries
 ├── /modules        # Optional heavy modules (WebDisplays, VoiceChat)
 ├── /mods           # Base + Pack-specific mods
 ├── /plugins        # Auth + Admin plugins
 ├── /config         # Synchronized configs
 ├── /runtime        # JVM files
 ├── /cache          # Temp data
 ├── /logs           # Server logs
 ├── /backups        # Hourly local tarballs before S3 sync
 ├── /generated      # Dimensions, world data
 ├── /auth           # JWT public keys
 ├── start.sh        # Docker entrypoint
 ├── server.jar      
 └── manifest.json   # Server definition
```

### Lifecycle Flow
```mermaid
stateDiagram-v2
    [*] --> CreateRequest: Admin clicks "Create Server"
    CreateRequest --> AWSProvision: Select AWS Tier
    AWSProvision --> DockerInit: EC2 Provisioned
    DockerInit --> CoreInstall: Download Arclight + Java 21
    CoreInstall --> BaseInstall: Inject Base Performance/Security
    BaseInstall --> ModuleInstall: Inject Optional Modules
    ModuleInstall --> RunContainer: Start start.sh
    RunContainer --> APIHook: Register Active State via Redis
    APIHook --> [*]: Online & Playable
```

---

## 9. Manifest & Modpack Distribution System

### Server Manifest JSON
Defines the exact state of a deployed server.
```json
{
  "id": "srv_99x8a1",
  "runtime": "arclight",
  "minecraft": "1.21.1",
  "tier": "Large",
  "ram": "32G",
  "modules": ["performance", "security", "voicechat"],
  "features": {
    "auth": true,
    "webdisplays": false
  }
}
```

### Client Pack Manifest JSON
Consumed by the Tauri Launcher to delta-patch files.
```json
{
  "id": "event-pack",
  "name": "Event Pack",
  "minecraft": "1.21.1",
  "loader": "neoforge",
  "java": "21",
  "ram": "6G",
  "server": {
    "ip": "play.Sherycraft.in",
    "port": 25565
  },
  "hashes": {
    "mods/embeddium.jar": "sha256_xyz...",
    "config/jei.cfg": "sha256_abc..."
  }
}
```

---

## 10. Admin Orchestration Panel & Real-time Telemetry

The Admin Panel acts as the central nervous system. It connects directly to the Node.js backend which proxies commands to EC2 and reads Docker stats.

### Features
- **Server Lifecycle:** Create, Delete, Start, Stop, Restart
- **Live Telemetry (Socket.IO):** TPS, RAM Usage, CPU load, Network I/O
- **Configuration:** Live Config Editor, Module Toggles, Pack Builder
- **Player Management:** Live Console, Ban System, Whitelist Management

### Redis Data Structures
- **Sessions:** `session:{userId} -> JWT Payload`
- **Server State:** `server:{serverId}:state -> running|stopped|starting`
- **Telemetry Stream:** `server:{serverId}:metrics -> [ {tps: 20.0, ram: "12G"} ]`

---

## 11. CI/CD & Deployment Pipeline

Strict adherence to automated deployments using GitHub Actions to maintain ecosystem parity.

```mermaid
graph LR
    Push[Git Push to main]
    subgraph "GitHub Actions Workflow"
        Lint[Lint & Test]
        BuildFront[Build Next.js Frontend]
        BuildBack[Build Express Backend]
        BuildLaunch[Build Tauri Launcher Mac/Win/Lin]
    end
    subgraph "Artifacts & Registries"
        DockerHub[Push to Docker Registry]
        R2[Upload Launcher Binaries to R2]
    end
    subgraph "AWS Production"
        Deploy[Rolling Update EC2 ASG]
        Restart[Restart Services]
    end

    Push --> Lint
    Lint --> BuildFront & BuildBack & BuildLaunch
    BuildFront & BuildBack --> DockerHub
    BuildLaunch --> R2
    DockerHub --> Deploy
    Deploy --> Restart
```

---

## 12. Core Separation of Concerns Principle

To prevent technical debt, the platform adheres strictly to the following boundary:

> **PRISM LAUNCHER CORE HANDLES:**
> Minecraft runtime execution, Java downloading, NeoForge extraction, Mojang library patching, and instance sandboxing.

> **SheryCRAFT PLATFORM HANDLES:**
> JWT Authentication, Pack distribution/delta-syncing, Dynamic AWS deployment, Docker isolation, Security plugins, Realtime telemetry, and UI presentation.

---
*End of Blueprint Document*

/*
 * pgwasi_port.c: the operating system PostgreSQL expects, for one process with no
 * neighbours. It is compiled to COBOL along with the rest of PostgreSQL by cobolc.
 *
 * PostgreSQL runs here in single-user mode (postgres --single / --boot): one backend,
 * no postmaster, no fork, no sockets. What a POSIX kernel would do is done here:
 *   - signals: handlers are remembered; kill() and raise() to ourselves call them
 *   - System V shared memory and semaphores: malloc, and counters nobody waits on
 *   - mmap(MAP_ANONYMOUS): calloc
 *   - users and groups: one user, "postgres"
 *   - dlopen: a table of the modules linked in (pgwasi_dl.c), nothing loaded at run time
 */
#include <errno.h>
#include <signal.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/types.h>
#include <sys/time.h>
#include <sys/resource.h>
#include <time.h>
#include <unistd.h>
#include <setjmp.h>
#include "pwd.h"
#include "grp.h"
#include "netdb.h"
#include "sys/wait.h"
#include "sys/ipc.h"
#include "sys/shm.h"
#include "sys/sem.h"

#define PGWASI_NSIG 65
static void (*handlers[PGWASI_NSIG])(int);
static sigset_t blocked;

int sigemptyset(sigset_t *s) { memset(s, 0, sizeof *s); return 0; }
int sigfillset(sigset_t *s) { memset(s, 0xff, sizeof *s); return 0; }
static int bitok(int n) { return n > 0 && n < (int)(8 * sizeof(sigset_t)) && n < PGWASI_NSIG; }
int sigaddset(sigset_t *s, int n) { if (!bitok(n)) { errno = EINVAL; return -1; } ((unsigned char *)s)[(n - 1) / 8] |= 1u << ((n - 1) % 8); return 0; }
int sigdelset(sigset_t *s, int n) { if (!bitok(n)) { errno = EINVAL; return -1; } ((unsigned char *)s)[(n - 1) / 8] &= ~(1u << ((n - 1) % 8)); return 0; }
int sigismember(const sigset_t *s, int n) { if (!bitok(n)) return 0; return (((const unsigned char *)s)[(n - 1) / 8] >> ((n - 1) % 8)) & 1; }
int sigprocmask(int how, const sigset_t *set, sigset_t *old)
{
    if (old) *old = blocked;
    if (!set) return 0;
    unsigned char *b = (unsigned char *)&blocked; const unsigned char *x = (const unsigned char *)set;
    for (size_t i = 0; i < sizeof blocked; i++)
        b[i] = how == SIG_BLOCK ? (b[i] | x[i]) : how == SIG_UNBLOCK ? (b[i] & ~x[i]) : x[i];
    return 0;
}
int sigaction(int n, const struct sigaction *act, struct sigaction *old)
{
    if (n <= 0 || n >= PGWASI_NSIG) { errno = EINVAL; return -1; }
    if (old) { memset(old, 0, sizeof *old); old->sa_handler = handlers[n] ? handlers[n] : SIG_DFL; }
    if (act) handlers[n] = act->sa_handler;
    return 0;
}
/* a signal to ourselves runs its handler now; nobody else exists */
static int deliver(int n)
{
    if (n <= 0 || n >= PGWASI_NSIG) { errno = EINVAL; return -1; }
    void (*h)(int) = handlers[n];
    if (h && h != SIG_IGN && h != SIG_DFL && !sigismember(&blocked, n)) h(n);
    return 0;
}
int kill(pid_t pid, int n)
{
    if (pid != getpid() && pid != 0) { errno = ESRCH; return -1; }
    if (n == 0) return 0;
    return deliver(n);
}
int raise(int n) { return deliver(n); }
/* SIG_IGN and SIG_ERR are these functions' addresses in wasi-libc's signal.h */
void __SIG_IGN(int n) { (void)n; }
void __SIG_ERR(int n) { (void)n; }
/* PID 42, naturally */
pid_t getpid(void) { return 42; }
/* atexit handlers: remembered, run by pgwasi_run_atexit (exit() in this libc does not) */
static void (*atexit_fns[32])(void);
static int natexit;
int atexit(void (*f)(void)) { if (natexit >= 32) return -1; atexit_fns[natexit++] = f; return 0; }
void pgwasi_run_atexit(void) { while (natexit > 0) atexit_fns[--natexit](); }
char *strsignal(int n) { static char b[32]; snprintf(b, sizeof b, "signal %d", n); return b; }
int setitimer(int which, const struct itimerval *nv, struct itimerval *ov) { if (ov) memset(ov, 0, sizeof *ov); return 0; }
unsigned alarm(unsigned s) { return 0; }

/* processes: there is one */
pid_t fork(void) { errno = ENOSYS; return -1; }
pid_t waitpid(pid_t p, int *st, int o) { errno = ECHILD; return -1; }
pid_t wait(int *st) { errno = ECHILD; return -1; }
pid_t setsid(void) { return getpid(); }
pid_t getppid(void) { return 1; }
int system(const char *c) { errno = ENOSYS; return -1; }
FILE *popen(const char *c, const char *m) { errno = ENOSYS; return NULL; }
int pclose(FILE *f) { errno = ECHILD; return -1; }

/* users */
uid_t getuid(void) { return 1000; }
uid_t geteuid(void) { return 1000; }
gid_t getgid(void) { return 1000; }
gid_t getegid(void) { return 1000; }
static struct passwd pw = { "postgres", "x", 1000, 1000, "PostgreSQL", ".", "/bin/false" };
struct passwd *getpwuid(uid_t u) { return &pw; }
struct passwd *getpwnam(const char *n) { return strcmp(n, "postgres") ? NULL : &pw; }
int getpwuid_r(uid_t u, struct passwd *p, char *buf, size_t n, struct passwd **r) { *p = pw; *r = p; return 0; }
int getpwnam_r(const char *nm, struct passwd *p, char *buf, size_t n, struct passwd **r) { *r = getpwnam(nm); if (*r) *p = pw; return 0; }
struct group *getgrnam(const char *n) { return NULL; }
struct group *getgrgid(gid_t g) { return NULL; }
int chown(const char *p, uid_t u, gid_t g) { return 0; }
mode_t umask(mode_t m) { return 077; }

int getrlimit(int r, struct rlimit *l) { l->rlim_cur = l->rlim_max = r == RLIMIT_STACK ? 8u << 20 : RLIM_INFINITY; return 0; }
int setrlimit(int r, const struct rlimit *l) { return 0; }
int getrusage(int who, struct rusage *u) { memset(u, 0, sizeof *u); return 0; }

/* System V shared memory: a malloc'd segment per id */
struct seg { int used; key_t key; size_t size; void *addr; };
static struct seg segs[16];
int shmget(key_t key, size_t size, int flags)
{
    for (int i = 0; i < 16; i++)
        if (segs[i].used && key != IPC_PRIVATE && segs[i].key == key) {
            if ((flags & IPC_CREAT) && (flags & IPC_EXCL)) { errno = EEXIST; return -1; }
            return i + 1;
        }
    if (!(flags & IPC_CREAT)) { errno = ENOENT; return -1; }
    for (int i = 0; i < 16; i++)
        if (!segs[i].used) {
            segs[i].addr = calloc(1, size ? size : 1);
            if (!segs[i].addr) { errno = ENOMEM; return -1; }
            segs[i].used = 1; segs[i].key = key; segs[i].size = size;
            return i + 1;
        }
    errno = ENOSPC; return -1;
}
void *shmat(int id, const void *a, int f) { if (id < 1 || id > 16 || !segs[id - 1].used) { errno = EINVAL; return (void *)-1; } return segs[id - 1].addr; }
int shmdt(const void *a) { return 0; }
int shmctl(int id, int cmd, struct shmid_ds *b)
{
    if (id < 1 || id > 16 || !segs[id - 1].used) { errno = EINVAL; return -1; }
    if (cmd == IPC_STAT && b) { memset(b, 0, sizeof *b); b->shm_segsz = segs[id - 1].size; b->shm_nattch = 1; b->shm_cpid = getpid(); }
    if (cmd == IPC_RMID) { segs[id - 1].used = 0; free(segs[id - 1].addr); segs[id - 1].addr = NULL; }
    return 0;
}
int shm_open(const char *n, int f, mode_t m) { errno = ENOSYS; return -1; }
int shm_unlink(const char *n) { errno = ENOSYS; return -1; }

/* System V semaphores: values kept, waits never block (no other process can post) */
static int semvals[64][32];
static int nsemsets;
int semget(key_t k, int n, int f) { if (nsemsets >= 64 || n > 32) { errno = ENOSPC; return -1; } return ++nsemsets; }
int semop(int id, struct sembuf *ops, size_t n)
{
    for (size_t i = 0; i < n; i++) {
        int *v = &semvals[(id - 1) & 63][ops[i].sem_num & 31];
        if (ops[i].sem_op < 0 && *v + ops[i].sem_op < 0) {
            if (ops[i].sem_flg & IPC_NOWAIT) { errno = EAGAIN; return -1; }
            /* a wait nobody can end: PostgreSQL would hang forever. Say so. */
            fprintf(stderr, "pgwasi: semop would wait forever (single process)\n");
            errno = EIDRM; return -1;
        }
        *v += ops[i].sem_op;
    }
    return 0;
}
int semctl(int id, int num, int cmd, ...)
{
    va_list ap; va_start(ap, cmd);
    int r = 0;
    if (cmd == SETVAL) semvals[(id - 1) & 63][num & 31] = va_arg(ap, int);
    else if (cmd == GETVAL) r = semvals[(id - 1) & 63][num & 31];
    else if (cmd == GETPID) r = 0;
    va_end(ap);
    return r;
}

/* mmap: anonymous memory only */
#define PGW_MAP_FAILED ((void *)-1)
void *mmap(void *a, size_t len, int prot, int flags, int fd, off_t off)
{
    if (fd != -1) { errno = ENOTSUP; return PGW_MAP_FAILED; }
    void *p = calloc(1, len ? len : 1);
    if (!p) { errno = ENOMEM; return PGW_MAP_FAILED; }
    return p;
}
int munmap(void *a, size_t len) { free(a); return 0; }
int msync(void *a, size_t len, int f) { return 0; }

/* sockets: none */
int socket(int d, int t, int p) { errno = EAFNOSUPPORT; return -1; }
int bind(int s, const struct sockaddr *a, socklen_t l) { errno = EBADF; return -1; }
int listen(int s, int b) { errno = EBADF; return -1; }
int connect(int s, const struct sockaddr *a, socklen_t l) { errno = EBADF; return -1; }
int getsockname(int s, struct sockaddr *a, socklen_t *l) { errno = EBADF; return -1; }
int setsockopt(int s, int lv, int n, const void *v, socklen_t l) { errno = EBADF; return -1; }
ssize_t recvfrom(int s, void *b, size_t n, int f, struct sockaddr *a, socklen_t *l) { errno = EBADF; return -1; }
ssize_t sendto(int s, const void *b, size_t n, int f, const struct sockaddr *a, socklen_t l) { errno = EBADF; return -1; }
int getaddrinfo(const char *n, const char *s, const struct addrinfo *h, struct addrinfo **r) { return EAI_FAIL; }
void freeaddrinfo(struct addrinfo *a) {}
const char *gai_strerror(int e) { return "no network in single-user COBOL"; }
int getnameinfo(const struct sockaddr *sa, socklen_t l, char *h, socklen_t hl, char *s, socklen_t sl, int f) { return EAI_FAIL; }

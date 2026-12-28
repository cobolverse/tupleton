/* pgwasi_compat.h: what WASI's libc leaves out and PostgreSQL's backend expects to see declared.
 * Force-included into every file. The implementations (mostly "single user, one process, no signals")
 * are in pgwasi_port.c, which is compiled to COBOL along with the rest. */
#ifndef PGWASI_COMPAT_H
#define PGWASI_COMPAT_H
/* Replace two WASI structs that are too small for PostgreSQL (before anything includes them). */
#define __wasilibc___struct_sockaddr_un_h
#define __wasilibc___struct_rusage_h
#include <__typedef_sa_family_t.h>
#include <__struct_timeval.h>
struct sockaddr_un { __attribute__((aligned(__BIGGEST_ALIGNMENT__))) sa_family_t sun_family; char sun_path[108]; };
struct rusage { struct timeval ru_utime, ru_stime; long ru_maxrss, ru_ixrss, ru_idrss, ru_isrss, ru_minflt, ru_majflt,
    ru_nswap, ru_inblock, ru_oublock, ru_msgsnd, ru_msgrcv, ru_nsignals, ru_nvcsw, ru_nivcsw; };
#include <signal.h>
#include <sys/types.h>
#include <sys/time.h>
#include <errno.h>
#include <stdint.h>
#include <sys/socket.h>
#include <netinet/in.h>
#ifndef SO_REUSEADDR
#define SO_REUSEADDR 2
#endif
#ifndef SO_KEEPALIVE
#define SO_KEEPALIVE 9
#endif
#ifndef SO_SNDBUF
#define SO_SNDBUF 7
#endif
#ifndef SO_RCVBUF
#define SO_RCVBUF 8
#endif
#ifndef SO_PEERCRED
#define SO_PEERCRED 17
#endif
#ifndef TCP_NODELAY
#define TCP_NODELAY 1
#endif

#ifndef SA_RESTART
struct sigaction { void (*sa_handler)(int); sigset_t sa_mask; int sa_flags; };
#define SA_RESTART 0x10000000
#define SA_NOCLDSTOP 1
int sigaction(int, const struct sigaction *, struct sigaction *);
int sigemptyset(sigset_t *);
int sigfillset(sigset_t *);
int sigaddset(sigset_t *, int);
int sigdelset(sigset_t *, int);
int sigismember(const sigset_t *, int);
int sigprocmask(int, const sigset_t *, sigset_t *);
int kill(pid_t, int);
#endif
#ifndef SIG_SETMASK
#define SIG_BLOCK 0
#define SIG_UNBLOCK 1
#define SIG_SETMASK 2
#endif
#ifndef EHOSTDOWN
#define EHOSTDOWN 112
#endif

#ifndef RLIMIT_STACK
typedef unsigned long long rlim_t;
struct rlimit { rlim_t rlim_cur, rlim_max; };
#define RLIMIT_STACK 3
#define RLIMIT_NOFILE 7
#define RLIM_INFINITY (~0ULL)
int getrlimit(int, struct rlimit *);
int setrlimit(int, const struct rlimit *);
#endif
#ifndef ITIMER_REAL
#define ITIMER_REAL 0
struct itimerval { struct timeval it_interval, it_value; };
int setitimer(int, const struct itimerval *, struct itimerval *);
#endif
pid_t fork(void);
pid_t setsid(void);
pid_t getppid(void);
uid_t geteuid(void);
uid_t getuid(void);
gid_t getgid(void);
gid_t getegid(void);
int pipe(int[2]);
int dup(int);
int dup2(int, int);
unsigned alarm(unsigned);
int chmod(const char *, mode_t);
int fchmod(int, mode_t);
mode_t umask(mode_t);
#endif

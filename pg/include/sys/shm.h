#ifndef PGWASI_SYS_SHM_H
#define PGWASI_SYS_SHM_H
#include <sys/ipc.h>
#include <time.h>
struct shmid_ds { struct ipc_perm shm_perm; size_t shm_segsz; time_t shm_atime, shm_dtime, shm_ctime; pid_t shm_cpid, shm_lpid; unsigned long shm_nattch; };
#define SHM_SHARE_MMU 0
int shmget(key_t, size_t, int);
void *shmat(int, const void *, int);
int shmdt(const void *);
int shmctl(int, int, struct shmid_ds *);
#endif

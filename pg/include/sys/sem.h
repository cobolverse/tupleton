#ifndef PGWASI_SYS_SEM_H
#define PGWASI_SYS_SEM_H
#include <sys/ipc.h>
struct sembuf { unsigned short sem_num; short sem_op, sem_flg; };
#define GETVAL 12
#define SETVAL 16
#define GETPID 11
int semget(key_t, int, int);
int semop(int, struct sembuf *, size_t);
int semctl(int, int, int, ...);
#endif

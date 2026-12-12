// Copyright (c) 2026 Henrik Juhl. All rights reserved.
namespace Club.Infrastructure.Repositories;

public class MemberStore : IMemberRepository
{
    public Task<Member?> Find(Guid id) => Task.FromResult<Member?>(null);
}

public class UnitOfWork : IUnitOfWork
{
    public Task Save() => Task.CompletedTask;
}
